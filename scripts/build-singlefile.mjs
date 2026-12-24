import fs from 'node:fs';
import path from 'node:path';

const rootDir = process.cwd();
const distDir = path.join(rootDir, 'dist');
const publicDir = path.join(rootDir, 'public');
const indexHtmlPath = path.join(distDir, 'index.html');

if (!fs.existsSync(indexHtmlPath)) {
  console.error('dist/index.html not found. Run vite build first.');
  process.exit(1);
}

let html = fs.readFileSync(indexHtmlPath, 'utf8');

// Mark as standalone single-file HTML so runtime saves self-contain directly
html = html.replace('<html ', '<html data-singlefile="true" ');

// Remove PWA manifest, service worker registration, and host-injected scripts (not usable on file://)
html = html.replace(/<link[^>]*rel=["']manifest["'][^>]*>\s*/gi, '');
html = html.replace(/<script[^>]*id=["']vite-plugin-pwa:register-sw["'][^>]*><\/script>\s*/gi, '');
html = html.replace(/<script[^>]*src=["']\/\.netlify\/[^"']*["'][^>]*><\/script>\s*/gi, '');
html = html.replace(/<!--\s*This site is hosted on Netlify[\s\S]*?-->\s*/gi, '');

// Inline SVG icon as data URI so there are zero missing local icon files on file://
const iconSvgPath = path.join(publicDir, 'icon.svg');
if (fs.existsSync(iconSvgPath)) {
  const iconB64 = fs.readFileSync(iconSvgPath).toString('base64');
  const dataUri = `data:image/svg+xml;base64,${iconB64}`;
  html = html.replace(/href=["']\/icon\.svg["']/gi, () => `href="${dataUri}"`);
  html = html.replace(/href=["']\/apple-touch-icon\.png["']/gi, () => `href="${dataUri}"`);
}

// Inline compiled CSS stylesheet(s)
const cssMatches = [...html.matchAll(/<link[^>]*rel=["']stylesheet["'][^>]*href=["'](\/assets\/[^"']+\.css)["'][^>]*>/gi)];
for (const match of cssMatches) {
  const relAsset = match[1].replace(/^\//, '');
  const cssPath = path.join(distDir, relAsset);
  if (fs.existsSync(cssPath)) {
    const cssContent = fs.readFileSync(cssPath, 'utf8').replace(/<\/style/gi, '<\\/style');
    html = html.replace(match[0], () => `<style>${cssContent}</style>`);
  }
}

// Extract and inline compiled JS bundle(s) at the end of <body>
const jsScripts = [];
const jsMatches = [...html.matchAll(/<script[^>]*type=["']module["'][^>]*src=["'](\/assets\/[^"']+\.js)["'][^>]*><\/script>/gi)];
for (const match of jsMatches) {
  const relAsset = match[1].replace(/^\//, '');
  const jsPath = path.join(distDir, relAsset);
  if (fs.existsSync(jsPath)) {
    const jsContent = fs.readFileSync(jsPath, 'utf8').replace(/<\/script/gi, '<\\/script');
    jsScripts.push(`<script type="module">${jsContent}</script>`);
    html = html.replace(match[0], '');
  }
}

if (jsScripts.length === 0) {
  console.error('No module JS bundle found in dist/index.html to inline.');
  process.exit(1);
}

html = html.replace('</body>', () => `  ${jsScripts.join('\n  ')}\n</body>`);

const outputFilename = '1000-Day-Habit-Tracker-Single.html';
fs.writeFileSync(path.join(distDir, outputFilename), html, 'utf8');
fs.writeFileSync(path.join(publicDir, outputFilename), html, 'utf8');

const sizeKb = (Buffer.byteLength(html, 'utf8') / 1024).toFixed(1);
console.log(`Built single-file standalone HTML: ${outputFilename} (${sizeKb} KB)`);
