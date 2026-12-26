'use strict';
// Draws the app icon and menu bar icon with Playwright's Chromium.
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const { icnsFromPngs } = require('../src/lib/icns');
const G = require('../src/glyphs.json'), out = path.join(__dirname, '../src/assets');
const icon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="100%" height="100%"><defs>
<linearGradient id="a" x1="0" y1="0" x2=".3" y2="1"><stop stop-color="#ff9ccd"/><stop offset=".55" stop-color="#ff2d92"/><stop offset="1" stop-color="#d1106c"/></linearGradient>
<linearGradient id="p" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#fff"/><stop offset="1" stop-color="#ffd3e8"/></linearGradient>
<filter id="s" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dy="14" stdDeviation="16" flood-color="#7a0038" flood-opacity=".35"/></filter></defs>
<rect x="100" y="100" width="824" height="824" rx="188" fill="url(#a)" filter="url(#s)"/>
<g filter="url(#s)">${[0, 72, 144, 216, 288].map(r => `<ellipse cx="512" cy="368" rx="104" ry="150" fill="url(#p)" fill-opacity=".93" transform="rotate(${r} 512 512)"/>`).join('')}</g>
<circle cx="512" cy="512" r="72" fill="#ff2d92"/><circle cx="512" cy="512" r="72" fill="none" stroke="#fff" stroke-width="12"/></svg>`;
(async () => {
  const b = await chromium.launch(), p = await b.newPage();
  const shot = async (html, n) => { await p.setViewportSize({ width: n, height: n }); await p.setContent(`<style>*{margin:0}svg{display:block}</style>${html}`); return p.screenshot({ omitBackground: true }); };
  const sizes = {};
  for (const [t, n] of [['ic11', 32], ['ic12', 64], ['ic07', 128], ['ic08', 256], ['ic09', 512], ['ic10', 1024]]) sizes[t] = await shot(icon, n);
  fs.writeFileSync(path.join(out, 'Blush.icns'), icnsFromPngs(sizes));
  fs.writeFileSync(path.join(out, 'icon.png'), sizes.ic08);
  const tray = `<svg viewBox="0 0 256 256" width="100%" height="100%">${G.flower}</svg>`;
  fs.writeFileSync(path.join(out, 'trayTemplate.png'), await shot(tray, 18));
  fs.writeFileSync(path.join(out, 'trayTemplate@2x.png'), await shot(tray, 36));
  await b.close();
})();
