/* LedgerFlow Personal - Android Preparation Script */
/* Ensures native plugins, manifest hardening, soft-keyboard resizing, and app icons are configured before Gradle builds the APK */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const MANIFEST = path.join(ROOT, 'android', 'app', 'src', 'main', 'AndroidManifest.xml');
const ICON_SVG = path.join(ROOT, 'assets', 'icon.svg');
const IS_WIN = process.platform === 'win32';

/* Helper to execute commands safely without shell escaping issues */
function run(cmd, args) {
    execFileSync(cmd, args, { stdio: 'inherit', cwd: ROOT });
}

/* 1. Install @capacitor/filesystem and @capacitor/share if missing */
function ensurePlugins() {
    const fsDir = path.join(ROOT, 'node_modules', '@capacitor', 'filesystem');
    const shDir = path.join(ROOT, 'node_modules', '@capacitor', 'share');
    if (fs.existsSync(fsDir) && fs.existsSync(shDir)) {
        console.log('Capacitor Filesystem and Share plugins already installed.');
        return;
    }
    const npm = IS_WIN ? 'npm.cmd' : 'npm';
    console.log('Installing @capacitor/filesystem and @capacitor/share...');
    run(npm, ['install', '--no-audit', '--no-fund', '@capacitor/filesystem@^6.0.2', '@capacitor/share@^6.0.3']);
    console.log('Installed native plugins successfully.');
}

/* 2. Patch AndroidManifest.xml with legacy storage permission, security flags, and keyboard resize mode */
function patchManifest() {
    if (!fs.existsSync(MANIFEST)) {
        throw new Error('AndroidManifest.xml not found at ' + MANIFEST);
    }
    let xml = fs.readFileSync(MANIFEST, 'utf8');

    /* Allow saving to Documents on Android 9/10 (Scoped Storage handles Android 11+) */
    const perm = '<uses-permission android:name="android.permission.WRITE_EXTERNAL_STORAGE" android:maxSdkVersion="29" />';
    if (!xml.includes('WRITE_EXTERNAL_STORAGE')) {
        xml = xml.replace(/<application\b/, perm + '\n    <application');
        console.log('Added WRITE_EXTERNAL_STORAGE permission (maxSdkVersion 29).');
    } else {
        console.log('WRITE_EXTERNAL_STORAGE permission already present.');
    }

    /* Disable unencrypted Android cloud and ADB backups */
    if (/android:allowBackup="true"/.test(xml)) {
        xml = xml.replace(/android:allowBackup="true"/, 'android:allowBackup="false"');
    } else if (!/android:allowBackup=/.test(xml)) {
        xml = xml.replace(/<application\b/, '<application android:allowBackup="false"');
    }

    /* Disable cleartext HTTP traffic */
    if (/android:usesCleartextTraffic="true"/.test(xml)) {
        xml = xml.replace(/android:usesCleartextTraffic="true"/, 'android:usesCleartextTraffic="false"');
    } else if (!/android:usesCleartextTraffic=/.test(xml)) {
        xml = xml.replace(/<application\b/, '<application android:usesCleartextTraffic="false"');
    }

    /* Ensure Android resizes the WebView cleanly when the soft keyboard opens */
    if (/android:windowSoftInputMode="[^"]*"/.test(xml)) {
        xml = xml.replace(/android:windowSoftInputMode="[^"]*"/, 'android:windowSoftInputMode="adjustResize"');
    } else if (/<activity\b/.test(xml)) {
        xml = xml.replace(/<activity\b/, '<activity android:windowSoftInputMode="adjustResize"');
    }

    fs.writeFileSync(MANIFEST, xml, 'utf8');
    console.log('Hardened AndroidManifest.xml successfully.');
}

/* 3. Generate Android launcher icons and splash screens when assets/icon.svg exists */
function generateIcons() {
    if (!fs.existsSync(ICON_SVG)) {
        console.log('assets/icon.svg not found, skipping icon generation.');
        return;
    }
    try {
        const dir = path.join(ROOT, 'assets');
        const iconPng = path.join(dir, 'icon-only.png');
        const fgPng = path.join(dir, 'icon-foreground.png');
        const bgPng = path.join(dir, 'icon-background.png');
        const splashPng = path.join(dir, 'splash.png');
        const splashDarkPng = path.join(dir, 'splash-dark.png');
        console.log('Generating Android launcher icons and splash screens...');
        run('sudo', ['apt-get', 'update', '-y']);
        run('sudo', ['apt-get', 'install', '-y', 'imagemagick', 'librsvg2-bin']);
        run('rsvg-convert', ['-w', '1024', '-h', '1024', ICON_SVG, '-o', iconPng]);
        fs.copyFileSync(iconPng, fgPng);
        run('convert', ['-size', '1024x1024', 'xc:#0f172a', bgPng]);
        run('convert', ['-size', '2732x2732', 'xc:#0f172a', '(', iconPng, '-resize', '600x600', ')', '-gravity', 'center', '-composite', splashPng]);
        fs.copyFileSync(splashPng, splashDarkPng);
        run(IS_WIN ? 'npx.cmd' : 'npx', ['@capacitor/assets', 'generate', '--android']);
        console.log('Generated Android icons and splash screens.');
    } catch (err) {
        console.warn('Icon generation skipped (APK build will continue):', err.message);
    }
}

/* Run all preparation steps with top-level error handling */
try {
    ensurePlugins();
    patchManifest();
    generateIcons();
} catch (err) {
    console.error('ERROR in prepare-android.js:', err.message);
    process.exit(1);
}
