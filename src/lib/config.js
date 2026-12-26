'use strict';
const fs = require('fs');
const path = require('path');
const { randomUUID } = require('crypto');

const LOOK = {
  tint: '#ff2d92', gradient: 35, iconStyle: 'tinted', glyph: '#ffffff', glyphSize: 58,
  radius: 24, shine: true, shadow: true, font: 'system',
  widgetColor: '#ee7f97', widgetText: '#ffffff', widgetOpacity: 88, widgetRadius: 22, widgetScale: 100,
  dockColor: '#ffffff', dockOpacity: 28, panelColor: '#5b4a48', panelOpacity: 45,
};
const DEFAULTS = {
  look: LOOK,
  dock: { show: true, position: 'bottom', size: 48, magnify: 150, gap: 6, labels: true, dots: true, trash: true, apps: null },
  library: { columns: 7, iconSize: 60, hotkey: 'Alt+Space', suggestions: true },
  showWidgets: true, lockWidgets: false, units: 'F',
  hideAppleDock: false, login: true, welcomed: false,
  widgets: null, apps: {}, looks: [], launches: {},
};
const RANGE = {
  gradient: [0, 100], glyphSize: [30, 85], radius: [0, 50], widgetOpacity: [10, 100], widgetRadius: [0, 60],
  widgetScale: [70, 160], dockOpacity: [0, 100], panelOpacity: [0, 100],
  size: [24, 96], magnify: [100, 220], gap: [0, 24], columns: [4, 10], iconSize: [36, 96],
};
const ONE_OF = {
  iconStyle: ['tinted', 'light', 'dark', 'clear', 'original'], font: ['system', 'rounded', 'serif', 'mono'],
  position: ['bottom', 'left', 'right'], units: ['F', 'C'],
  hotkey: ['Alt+Space', 'Control+Alt+Space', 'Command+Shift+A', 'Command+Shift+Space', 'off'],
};
const KINDS = ['calendar', 'weather', 'clock', 'battery', 'note', 'photo', 'countdown', 'todo', 'greeting', 'storage'];
const SIZES = ['s', 'm', 'l'];

const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
const isHex = v => typeof v === 'string' && /^#[\da-f]{6}$/i.test(v);
const str = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');
const num = v => (typeof v === 'number' && Number.isFinite(v) ? v : null);

function pick(defaults, saved) {
  const out = {};
  for (const [k, d] of Object.entries(defaults)) {
    const v = isObj(saved) ? saved[k] : undefined;
    out[k] = d;
    if (d === null || typeof d === 'object') continue;
    if (typeof v !== typeof d) continue;
    if (typeof d === 'number') {
      if (Number.isFinite(v)) out[k] = RANGE[k] ? Math.min(RANGE[k][1], Math.max(RANGE[k][0], v)) : v;
    } else if (ONE_OF[k]) {
      if (ONE_OF[k].includes(v)) out[k] = v;
    } else if (isHex(d)) {
      if (isHex(v)) out[k] = v.toLowerCase();
    } else out[k] = v;
  }
  return out;
}

const DAY = /^\d{4}-\d\d-\d\d$/;
function widget(w) {
  if (!isObj(w) || !KINDS.includes(w.kind)) return null;
  return {
    id: str(w.id, 60) || randomUUID(), kind: w.kind, size: SIZES.includes(w.size) ? w.size : 's',
    x: Math.round(num(w.x) ?? 24), y: Math.round(num(w.y) ?? 24),
    color: isHex(w.color) ? w.color : '', text: str(w.text, 5000), title: str(w.title, 80),
    date: DAY.test(w.date) ? w.date : '', photo: str(w.photo, 1000), face: w.face === 'digital' ? 'digital' : 'analog',
    lat: num(w.lat), lon: num(w.lon),
  };
}

const starterWidgets = () => [
  { kind: 'calendar', x: 20, y: 20 }, { kind: 'weather', x: 194, y: 20 },
  { kind: 'note', size: 'm', x: 20, y: 194, text: '' },
].map(widget);

function normalize(saved) {
  const s = isObj(saved) ? saved : {};
  const c = pick(DEFAULTS, s);
  c.look = pick(LOOK, s.look);
  c.dock = pick(DEFAULTS.dock, s.dock);
  c.dock.apps = Array.isArray(s.dock?.apps)
    ? [...new Set(s.dock.apps.filter(a => typeof a === 'string'))].slice(0, 60) : null;
  c.library = pick(DEFAULTS.library, s.library);
  c.library.columns = Math.round(c.library.columns);
  c.widgets = Array.isArray(s.widgets) ? s.widgets.map(widget).filter(Boolean).slice(0, 40) : starterWidgets();
  const seen = new Set();
  for (const w of c.widgets) { if (seen.has(w.id)) w.id = randomUUID(); seen.add(w.id); }
  c.apps = {};
  if (isObj(s.apps)) {
    for (const [p, a] of Object.entries(s.apps)) {
      if (!isObj(a) || p[0] !== '/') continue;
      const o = {};
      if (str(a.name, 60).trim()) o.name = str(a.name, 60);
      if (/^[a-z\d-]{1,60}$/.test(str(a.glyph, 61))) o.glyph = a.glyph;
      if (str(a.emoji, 16).trim()) o.emoji = str(a.emoji, 16).trim();
      if (isHex(a.tint)) o.tint = a.tint;
      if (a.hidden === true) o.hidden = true;
      if (Object.keys(o).length) c.apps[p] = o;
    }
  }
  c.looks = Array.isArray(s.looks)
    ? s.looks.filter(l => isObj(l) && str(l.name, 40).trim()).slice(0, 60)
      .map(l => ({ name: str(l.name, 40).trim(), look: pick(LOOK, l.look) })) : [];
  c.launches = {};
  if (isObj(s.launches)) for (const [p, n] of Object.entries(s.launches)) if (p[0] === '/' && num(n) > 0) c.launches[p] = n;
  return c;
}

// Changes one value, e.g. set(cfg, ['look', 'tint'], '#ff0000'). undefined removes it.
function setPath(cfg, keys, value) {
  if (!Array.isArray(keys) || !keys.length || !Object.hasOwn(DEFAULTS, keys[0])) return cfg;
  if (keys.some(k => typeof k !== 'string' || ['__proto__', 'constructor', 'prototype'].includes(k))) return cfg;
  const copy = structuredClone(cfg);
  let o = copy;
  for (const k of keys.slice(0, -1)) o = isObj(o[k]) ? o[k] : (o[k] = {});
  const last = keys[keys.length - 1];
  if (value === undefined || value === null) delete o[last]; else o[last] = value;
  return normalize(copy);
}

function load(file) {
  let text;
  try { text = fs.readFileSync(file, 'utf8'); } catch { return normalize({}); }
  try { return normalize(JSON.parse(text)); } catch {
    try { fs.copyFileSync(file, file + '.broken'); } catch {}
    return normalize({});
  }
}
// Writes beside the file, then swaps, so a crash mid-save can't eat the settings.
function save(file, cfg) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file + '.tmp', JSON.stringify(cfg, null, 1));
  fs.renameSync(file + '.tmp', file);
}

module.exports = { normalize, setPath, load, save, widget, LOOK, KINDS };
