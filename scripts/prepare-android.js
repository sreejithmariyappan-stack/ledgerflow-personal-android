/**
 * LedgerFlow Personal — Android Preparation Script
 *
 * 1. Ensures @capacitor/filesystem and @capacitor/share are installed.
 * 2. Adds WRITE_EXTERNAL_STORAGE (maxSdkVersion="29") to AndroidManifest.xml
 *    and hardens allowBackup / usesCleartextTraffic flags.
 * 3. Generates Android launcher icons & splash screens from assets/icon.svg.
 *
 * Note: Uses execFileSync (no shell) so copy-paste backslash issues cannot break it.
 */

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const MANIFEST_PATH = path.join(ROOT, 'android', 'app', 'src', 'main', 'AndroidManifest.xml');
const ICON_SVG = path.join(ROOT, 'assets', 'icon.svg');

/**
 * Installs @capacitor/filesystem and @capacitor/share if missing from node_modules.
 */
function ensureNativePlugins() {
    const fsPluginDir = path.join(ROOT, 'node_modules', '@capacitor', 'filesystem');
    const sharePluginDir = path.join(ROOT, 'node_modules', '@capacitor', 'share');

    if (!fs.existsSync(fsPluginDir) || !fs.existsSync(sharePluginDir)) {
        const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';
        console.log('Installing @capacitor/filesystem and @capacitor/share for native Android storage...');
        try {
            execFileSync(
                npmCmd,
                ['install', '--no-audit', '--no-fund', '@capacitor/filesystem@^6.0.2', '@capacitor/share@^6.0.3'],
                { stdio: 'inherit', cwd: ROOT }
            );
            console.log('✓ Installed @capacitor/filesystem and @capacitor/share');
        } catch (err) {
            console.error('ERROR: Failed to install Capacitor native plugins:', err.message);
            process.exit(1);
        }
    } else {
        console.log('✓ Native Filesystem & Share plugins already installed');
    }
} // end ensureNativePlugins

/**
 * Patches AndroidManifest.xml with legacy storage permission (Android 9/10)
 * and disables unencrypted cloud/ADB backups and cleartext HTTP traffic.
 */
function patchAndroidManifest() {
    if (!fs.existsSync(MANIFEST_PATH)) {
        console.error('ERROR: AndroidManifest.xml not found at:', MANIFEST_PATH);
        process.exit(1);
    }

    try {
        let xml = fs.readFileSync(MANIFEST_PATH, 'utf8');
        const permTag = '<uses-permission android:name="android.permission.WRITE_EXTERNAL_STORAGE" android:maxSdkVersion="29" />';

        // Add legacy external storage permission for Android 9 and 10 (API <= 29)
        if (!xml.includes('android.permission.WRITE_EXTERNAL_STORAGE')) {
            xml = xml.replace(/<application\b/, permTag + '\n    <application');
            console.log('✓ Added WRITE_EXTERNAL_STORAGE permission to AndroidManifest.xml');
        } else {
            console.log('✓ WRITE_EXTERNAL_STORAGE permission already present');
        }

        // Security Hardening: Disable unencrypted Android cloud/ADB backups
        if (/android:allowBackup="true"/.test(xml)) {
            xml = xml.replace(/android:allowBackup="true"/, 'android:allowBackup="false"');
        } else if (!/android:allowBackup=/.test(xml)) {
            xml = xml.replace(/<application\b/, '<application android:allowBackup="false"');
        }

        // Security Hardening: Block cleartext HTTP traffic inside the WebView
        if (/android:usesCleartextTraffic="true"/.test(xml)) {
            xml = xml.replace(/android:usesCleartextTraffic="true"/, 'android:usesCleartextTraffic="false"');
        } else if (!/android:usesCleartextTraffic=/.test(xml)) {
            xml = xml.replace(/<application\b/, '<application android:usesCleartextTraffic="false"');
        }

        fs.writeFileSync(MANIFEST_PATH, xml, 'utf8');
        console.log('✓ Hardened AndroidManifest.xml (allowBackup=false, usesCleartextTraffic=false)');
    } catch (err) {
        console.error('ERROR: Failed to patch AndroidManifest.xml:', err.message);
        process.exit(1);
    }
} // end patchAndroidManifest

/**
 * Generates Android launcher icons and splash screens from assets/icon.svg
 * if the SVG asset is present in the repository.
 */
function generateIcons() {
    if (!fs.existsSync(ICON_SVG)) {
        console.log('ℹ assets/icon.svg not found — skipping custom icon generation');
        return;
    }

    try {
        const npxCmd = process.platform === 'win32' ? 'npx.cmd' : 'npx';
        const assetsDir = path.join(ROOT, 'assets');
        const iconOnlyPng = path.join(assetsDir, 'icon-only.png');
        const iconForegroundPng = path.join(assetsDir, 'icon-foreground.png');
        const iconBgPng = path.join(assetsDir, 'icon-background.png');
        const splashPng = path.join(assetsDir, 'splash.png');
        const splashDarkPng = path.join(assetsDir, 'splash-dark.png');

        console.log('Generating Android launcher icons & splash screens...');
        execFileSync('sudo', ['apt-get', 'update', '-y'], { stdio: 'inherit', cwd: ROOT });
        execFileSync('sudo', ['apt-get', 'install', '-y', 'imagemagick', 'librsvg2-bin'], { stdio: 'inherit', cwd: ROOT });

        execFileSync('rsvg-convert', ['-w', '1024', '-h', '1024', ICON_SVG, '-o', iconOnlyPng], { stdio: 'inherit', cwd: ROOT });
        fs.copyFileSync(iconOnlyPng, iconForegroundPng);

        execFileSync('convert', ['-size', '1024x1024', 'xc:#0f172a', iconBgPng], { stdio: 'inherit', cwd: ROOT });
        execFileSync('convert', [
            '-size', '2732x2732',
            'xc:#0f172a',
            '(', iconOnlyPng, '-resize', '600x600', ')',
            '-gravity', 'center',
            '-composite',
            splashPng
        ], { stdio: 'inherit', cwd: ROOT });
        fs.copyFileSync(splashPng, splashDarkPng);

        execFileSync(npxCmd, ['@capacitor/assets', 'generate', '--android'], { stdio: 'inherit', cwd: ROOT });
        console.log('✓ Generated Android icons & splash screens');
    } catch (err) {
        console.warn('⚠ Icon generation skipped due to error (APK build will continue):', err.message);
    }
} // end generateIcons

// Execute Android preparation pipeline
ensureNativePlugins();
patchAndroidManifest();
generateIcons();
