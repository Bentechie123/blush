'use strict';
/* Shared by every window: colours, icon tiles, escaping. */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const svg = inner => `<svg viewBox="0 0 256 256" aria-hidden="true">${inner}</svg>`;

const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const hex = c => '#' + c.map(v => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => { const x = rgb(a), y = rgb(b); return hex(x.map((v, i) => v + (y[i] - v) * t)); };
const fade = (h, pct) => `rgba(${rgb(h).join()},${pct / 100})`;
const lum = h => { const [r, g, b] = rgb(h).map(v => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b; };
const inkOn = h => (lum(h) > .36 ? '#2a1220' : '#ffffff');
function hsl(h, s, l) {
  const f = n => { const k = (n + h / 30) % 12; return 255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1))); };
  return hex([f(0), f(8), f(4)]);
}

const FONTS = {
  system: '-apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif',
  rounded: 'ui-rounded, "SF Pro Rounded", "Arial Rounded MT Bold", -apple-system, sans-serif',
  serif: 'ui-serif, "New York", Georgia, serif', mono: 'ui-monospace, "SF Mono", Menlo, monospace',
};

function tileColors(look, tint) {
  const t = tint || look.tint, g = look.gradient / 100;
  const top = mix(t, '#ffffff', g * .45), low = mix(t, '#000000', g * .22);
  switch (look.iconStyle) {
    case 'light': return ['linear-gradient(170deg,#ffffff,#f1edf0)', low];
    case 'dark': return ['linear-gradient(170deg,#3a3338,#171316)', mix(t, '#ffffff', .12)];
    case 'clear': return [`linear-gradient(170deg,rgba(255,255,255,.42),${fade(t, 26)})`, look.glyph];
    default: return [`linear-gradient(170deg,${top},${low})`, look.glyph];
  }
}
function applyLook(look, root = document.documentElement) {
  const [bg, fg] = tileColors(look);
  const v = {
    '--tile': bg, '--glyph': fg, '--tile-r': look.radius / 100, '--glyph-k': look.glyphSize / 100,
    '--shine': look.shine && look.iconStyle !== 'original' ? 'inset 0 1px 1px rgba(255,255,255,.55), inset 0 -1px 1px rgba(255,255,255,.18)' : 'inset 0 0 0 0 transparent',
    '--lift': look.shadow ? '0 2px 6px rgba(0,0,0,.28)' : '0 0 0 transparent',
    '--w-bg': fade(look.widgetColor, look.widgetOpacity), '--w-ink': look.widgetText, '--w-r': look.widgetRadius + 'px', '--w-k': look.widgetScale / 100,
    '--dock-bg': fade(look.dockColor, look.dockOpacity), '--panel-bg': fade(look.panelColor, look.panelOpacity),
    '--panel-ink': look.panelOpacity > 40 ? inkOn(look.panelColor) : '#ffffff',
    '--tint': look.tint, '--on-tint': inkOn(look.tint), '--font': FONTS[look.font],
  };
  for (const k in v) root.style.setProperty(k, v[k]);
}

/* Turns a real app icon into a one-colour cut-out: find the icon's own background, keep what differs from it. */
const art = new Map();
function iconArt(path) {
  if (!art.has(path)) {
    art.set(path, api.icon(path).then(async url => {
      if (!url) return { url: '', mask: '' };
      const img = new Image();
      img.src = url;
      await img.decode();
      return { url, mask: cutOut(img) };
    }).catch(() => ({ url: '', mask: '' })));
  }
  return art.get(path);
}
function cutOut(img) {
  const N = 192, c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d', { willReadFrequently: true });
  const k = 1024 / 824, d = N * k; // Mac icons keep a margin around the art; crop it off
  g.drawImage(img, (N - d) / 2, (N - d) / 2, d, d);
  const im = g.getImageData(0, 0, N, N), p = im.data;
  const at = (x, y) => { const i = (Math.round(y * (N - 1)) * N + Math.round(x * (N - 1))) * 4; return [p[i], p[i + 1], p[i + 2], p[i + 3]]; };
  const edge = [at(.5, .07), at(.07, .5), at(.93, .5), at(.5, .93)];
  const solid = edge.filter(e => e[3] > 200);
  const step = (x, a, b) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
  let total = 0;
  const L = (r, g2, b) => (.3 * r + .59 * g2 + .11 * b) / 255;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = (y * N + x) * 4;
    let a;
    if (solid.length >= 3) {
      const far = Math.min(...solid.map(e => Math.hypot(p[i] - e[0], p[i + 1] - e[1], p[i + 2] - e[2])));
      const rim = Math.min(x, y, N - 1 - x, N - 1 - y) / N;
      a = step(far, 40, 150) * (p[i + 3] / 255) * step(rim, .05, .09);
    } else a = (p[i + 3] / 255) * (.35 + .65 * L(p[i], p[i + 1], p[i + 2]));
    total += a;
    p[i] = p[i + 1] = p[i + 2] = 255;
    p[i + 3] = a * 255;
  }
  if (total / (N * N) < .015) return ''; // nothing stood out: caller shows the first letter
  g.putImageData(im, 0, 0);
  return c.toDataURL();
}

/* Builds one icon. Real artwork arrives a moment later when it has to be read from disk. */
function tile(app, look) {
  const el = document.createElement('span');
  el.className = 'tile';
  if (app.tint) { const [bg, fg] = tileColors(look, app.tint); el.style.setProperty('--tile', bg); el.style.setProperty('--glyph', fg); }
  const letter = () => { el.innerHTML = `<b class="letter">${esc([...app.name][0] || '?')}</b>`; };
  if (app.emoji) el.innerHTML = `<b class="emoji">${esc(app.emoji)}</b>`;
  else if (look.iconStyle === 'original') {
    letter();
    iconArt(app.path).then(a => { if (a.url) { el.classList.add('real'); el.innerHTML = `<img alt="" draggable="false" src="${a.url}">`; } });
  } else if (app.live === 'calendar') {
    const d = new Date();
    el.innerHTML = `<span class="cal"><i>${esc(d.toLocaleDateString(undefined, { weekday: 'short' }))}</i><b>${d.getDate()}</b></span>`;
  } else if (app.svg) el.innerHTML = svg(app.svg);
  else {
    letter();
    iconArt(app.path).then(a => { if (a.mask) el.innerHTML = `<span class="cut" style="-webkit-mask-image:url(${a.mask})"></span>`; });
  }
  return el;
}
