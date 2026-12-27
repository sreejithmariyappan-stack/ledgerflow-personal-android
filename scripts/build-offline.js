/**
 * LedgerFlow Personal — Offline Web Bundle Builder
 *
 * Converts src/index.html (which uses online CDNs for Tailwind, Chart.js, and SheetJS)
 * into a 100% self-contained offline bundle inside www/ for Capacitor Android.
 */

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const SRC_HTML = path.join(ROOT, 'src', 'index.html');
const WWW_DIR = path.join(ROOT, 'www');
const VENDOR_DIR = path.join(WWW_DIR, 'vendor');
const TMP_CSS_IN = path.join(ROOT, '.tailwind-input.css');

function main() {
    if (!fs.existsSync(SRC_HTML)) {
        console.error('ERROR: src/index.html not found.');
        console.error('Please copy your ledgerflow_personal.html file to src/index.html first.');
        process.exit(1);
    }

    // 1. Prepare www/vendor directory
    fs.mkdirSync(VENDOR_DIR, { recursive: true });

    // 2. Copy Chart.js locally
    const chartSrc = path.join(ROOT, 'node_modules', 'chart.js', 'dist', 'chart.umd.js');
    const chartDest = path.join(VENDOR_DIR, 'chart.umd.min.js');
    fs.copyFileSync(chartSrc, chartDest);
    console.log('✓ Bundled Chart.js locally');

    // 3. Copy SheetJS (xlsx) locally
    const xlsxSrc = path.join(ROOT, 'node_modules', 'xlsx', 'dist', 'xlsx.full.min.js');
    const xlsxDest = path.join(VENDOR_DIR, 'xlsx.full.min.js');
    fs.copyFileSync(xlsxSrc, xlsxDest);
    console.log('✓ Bundled SheetJS (xlsx) locally');

    // 4. Compile Tailwind CSS statically from src/index.html (100% offline, zero runtime CDN)
    fs.writeFileSync(TMP_CSS_IN, '@tailwind base;\n@tailwind components;\n@tailwind utilities;\n', 'utf8');
    const tailwindOut = path.join(VENDOR_DIR, 'tailwind.css');
    const twBin = path.join(ROOT, 'node_modules', '.bin', process.platform === 'win32' ? 'tailwindcss.cmd' : 'tailwindcss');
    execFileSync(
        twBin,
        ['-i', TMP_CSS_IN, '-o', tailwindOut, '--content', SRC_HTML, '--minify'],
        { stdio: 'inherit', cwd: ROOT }
    );
    fs.unlinkSync(TMP_CSS_IN);
    console.log('✓ Compiled static offline Tailwind CSS');

    // 5. Rewrite CDN tags in src/index.html to local ./vendor/ paths
    let html = fs.readFileSync(SRC_HTML, 'utf8');

    // Strip any accidental markdown code fences pasted at the top/bottom of src/index.html
    html = html.replace(/^\s*\x60{3}[a-zA-Z]*\r?\n/, '');
    html = html.replace(/\r?\n\x60{3}\s*(?:eof)?\s*$/i, '');

    // Replace Tailwind Play CDN with compiled static CSS
    html = html.replace(
        /<script\s+src="https:\/\/cdn\.tailwindcss\.com"><\/script>/i,
        '<link rel="stylesheet" href="./vendor/tailwind.css">'
    );

    // Remove online Google Fonts links (falls back cleanly to Android system sans-serif offline)
    html = html.replace(/<link[^>]*fonts\.googleapis\.com[^>]*>\s*/gi, '');
    html = html.replace(/<link[^>]*fonts\.gstatic\.com[^>]*>\s*/gi, '');

    // Replace Chart.js CDN with local copy
    html = html.replace(
        /<script\s+src="https:\/\/cdn\.jsdelivr\.net\/npm\/chart\.js[^"]*"><\/script>/i,
        '<script src="./vendor/chart.umd.min.js"></script>'
    );

    // Replace SheetJS CDN with local copy
    html = html.replace(
        /<script\s+src="https:\/\/cdn\.sheetjs\.com\/[^"]*xlsx\.full\.min\.js"><\/script>/i,
        '<script src="./vendor/xlsx.full.min.js"></script>'
    );

    // 6. Inject strict offline Content-Security-Policy (blocks external network calls & remote scripts)
    const cspMeta = '<meta http-equiv="Content-Security-Policy" content="default-src \'self\' https://localhost capacitor://localhost; script-src \'self\' \'unsafe-inline\'; style-src \'self\' \'unsafe-inline\'; img-src \'self\' data: blob:; font-src \'self\' data:; connect-src \'self\' https://localhost; object-src \'none\'; base-uri \'self\';">';
    if (!/http-equiv=["']Content-Security-Policy["']/i.test(html)) {
        html = html.replace(/<head>/i, '<head>\n    ' + cspMeta);
        console.log('✓ Injected strict offline Content-Security-Policy');
    }

    fs.writeFileSync(path.join(WWW_DIR, 'index.html'), html, 'utf8');
    console.log('✓ Generated offline www/index.html successfully!');
}

main();
