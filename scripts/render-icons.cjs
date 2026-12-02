// Renders PWA PNG icons from public/icons/icon.svg using the preinstalled Playwright Chromium.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
(async () => {
  const svg = fs.readFileSync(path.join(__dirname, '../public/icons/icon.svg'), 'utf8');
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const out = [['icon-192.png', 192, 0], ['icon-512.png', 512, 0], ['apple-touch-icon.png', 180, 0], ['icon-maskable-512.png', 512, 1]];
  for (const [name, size, maskable] of out) {
    await page.setViewportSize({ width: size, height: size });
    const inner = maskable ? svg.replace('rx="112"', 'rx="0"') : svg;
    await page.setContent(`<html><body style="margin:0;background:${maskable ? '#0d0b0a' : 'transparent'}"><div style="width:${size}px;height:${size}px;${maskable ? 'padding:10%;box-sizing:border-box' : ''}">${inner.replace('<svg ', '<svg width="100%" height="100%" ')}</div></body></html>`);
    await page.screenshot({ path: path.join(__dirname, '../public/icons', name), omitBackground: !maskable });
  }
  await browser.close();
})();
