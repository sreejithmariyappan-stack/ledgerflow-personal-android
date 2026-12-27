/**
 * LedgerFlow Personal — Android Preparation Script
 *
 * 1. Ensures @capacitor/filesystem and @capacitor/share are installed.
 * 2. Adds WRITE_EXTERNAL_STORAGE (maxSdkVersion="29") to AndroidManifest.xml
 *    and hardens allowBackup / usesCleartextTraffic flags.
 * 3. Generates Android launcher icons & splash screens from assets/icon.svg.
 */

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const MANIFEST_PATH = path.join(ROOT, 'android', 'app', 'src', 'main', 'AndroidManifest.xml');
const ICON_SVG = path.join(ROOT, 'assets', 'icon.svg');

function ensureNativePlugins() {
    const fsPluginDir = path.join(ROOT, 'node_modules', '@capacitor', 'filesystem');
    const sharePluginDir = path.join(ROOT, 'node_modules', '@capacitor', 'share');

    if (!fs.existsSync(fsPluginDir) || !fs.existsSync(sharePluginDir)) {
        console.log('Installing @capacitor/filesystem and @capacitor/share for native Android storage...');
        execSync('npm install --no-audit --no-fund @capacitor/filesystem@^6.0.2 @capacitor/share@^6.0.3', {
            stdio: 'inherit',
            cwd: ROOT
        });
        console.log('✓ Installed @capacitor/filesystem and @capacitor/share');
    } else {
        console.log('✓ Native Filesystem & Share plugins already installed');
    }
}

function patchAndroidManifest() {
    if (!fs.existsSync(MANIFEST_PATH)) {
        console.error('AndroidManifest.xml not found at:', MANIFEST_PATH);
        process.exit(1);
    }

    let xml = fs.readFileSync(MANIFEST_PATH, 'utf8');
    const permTag = '<uses-permission android:name="android.permission.WRITE_EXTERNAL_STORAGE" android:maxSdkVersion="29" />';

    if (!xml.includes('android.permission.WRITE_EXTERNAL_STORAGE')) {
        xml = xml.replace('<application', permTag + '\n    <application');
        console.log('✓ Added WRITE_EXTERNAL_STORAGE permission to AndroidManifest.xml');
    } else {
        console.log('✓ WRITE_EXTERNAL_STORAGE permission already present');
    }

    // Security Hardening: Disable unencrypted Android cloud/ADB backups & cleartext HTTP traffic
    if (/android:allowBackup="true"/.test(xml)) {
        xml = xml.replace(/android:allowBackup="true"/, 'android:allowBackup="false"');
    } else if (!/android:allowBackup=/.test(xml)) {
        xml = xml.replace(/<application\b/, '<application android:allowBackup="false"');
    }

    if (/android:usesCleartextTraffic="true"/.test(xml)) {
        xml = xml.replace(/android:usesCleartextTraffic="true"/, 'android:usesCleartextTraffic="false"');
    } else if (!/android:usesCleartextTraffic=/.test(xml)) {
        xml = xml.replace(/<application\b/, '<application android:usesCleartextTraffic="false"');
    }

    fs.writeFileSync(MANIFEST_PATH, xml, 'utf8');
    console.log('✓ Hardened AndroidManifest.xml (allowBackup=false, usesCleartextTraffic=false)');
}

function generateIcons() {
    if (!fs.existsSync(ICON_SVG)) {
        console.log('ℹ assets/icon.svg not found — skipping custom icon generation');
        return;
    }

    try {
        console.log('Generating Android launcher icons & splash screens...');
        execSync('sudo apt-get update -y && sudo apt-get install -y imagemagick librsvg2-bin', { stdio: 'inherit', cwd: ROOT });
        execSync('rsvg-convert -w 1024 -h 1024 assets/icon.svg -o assets/icon-only.png', { stdio: 'inherit', cwd: ROOT });
        fs.copyFileSync(path.join(ROOT, 'assets', 'icon-only.png'), path.join(ROOT, 'assets', 'icon-foreground.png'));
        execSync('convert -size 1024x1024 xc:"#0f172a" assets/icon-background.png', { stdio: 'inherit', cwd: ROOT });
        execSync('convert -size 2732x2732 xc:"#0f172a" \\( assets/icon-only.png -resize 600x600 \\) -gravity center -composite assets/splash.png', { stdio: 'inherit', cwd: ROOT });
        fs.copyFileSync(path.join(ROOT, 'assets', 'splash.png'), path.join(ROOT, 'assets', 'splash-dark.png'));
        execSync('npx @capacitor/assets generate --android', { stdio: 'inherit', cwd: ROOT });
        console.log('✓ Generated Android icons & splash screens');
    } catch (err) {
        console.warn('⚠ Icon generation skipped due to error (APK build will continue):', err.message);
    }
}

ensureNativePlugins();
patchAndroidManifest();
generateIcons();
