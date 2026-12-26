'use strict';
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const { parsePlist } = require('./plist');
const { pngFromIcns } = require('./icns');

// Bundle id -> glyph name (Phosphor "fill" set).
const A = 'com.apple.';
const GLYPHS = {
  [A + 'finder']: 'smiley', [A + 'systempreferences']: 'gear-six', [A + 'AppStore']: 'app-store-logo',
  [A + 'iWork.Numbers']: 'chart-bar', [A + 'iWork.Pages']: 'pencil-line', [A + 'iWork.Keynote']: 'presentation-chart',
  [A + 'Numbers']: 'chart-bar', [A + 'Pages']: 'pencil-line', [A + 'Keynote']: 'presentation-chart',
  [A + 'Photos']: 'flower', [A + 'Safari']: 'compass', [A + 'weather']: 'cloud-sun', [A + 'iBooksX']: 'book-open',
  [A + 'calculator']: 'calculator', [A + 'Chess']: 'crown', [A + 'clock']: 'clock', [A + 'AddressBook']: 'address-book',
  [A + 'FaceTime']: 'video-camera', [A + 'findmy']: 'crosshair', [A + 'freeform']: 'scribble-loop',
  [A + 'garageband10']: 'guitar', [A + 'Home']: 'house', [A + 'iMovieApp']: 'film-slate', [A + 'Maps']: 'map-trifold',
  [A + 'mail']: 'envelope-simple', [A + 'MobileSMS']: 'chat-circle', [A + 'Music']: 'music-notes', [A + 'news']: 'newspaper',
  [A + 'Notes']: 'note', [A + 'Passwords']: 'key', [A + 'PhotoBooth']: 'camera', [A + 'podcasts']: 'apple-podcasts-logo',
  [A + 'reminders']: 'list-checks', [A + 'stocks']: 'chart-line-up', [A + 'TV']: 'television-simple',
  [A + 'VoiceMemos']: 'waveform', [A + 'Image_Capture']: 'scan', [A + 'ActivityMonitor']: 'pulse',
  [A + 'airport.airportutility']: 'wifi-high', [A + 'audio.AudioMIDISetup']: 'piano-keys', [A + 'Automator']: 'robot',
  [A + 'BluetoothFileExchange']: 'bluetooth', [A + 'ColorSyncUtility']: 'palette', [A + 'Console']: 'article',
  [A + 'Dictionary']: 'text-aa', [A + 'DigitalColorMeter']: 'eyedropper', [A + 'DiskUtility']: 'hard-drive',
  [A + 'FontBook']: 'text-t', [A + 'grapher']: 'function', [A + 'MigrateAssistant']: 'arrows-left-right',
  [A + 'exposelauncher']: 'squares-four', [A + 'launchpad.launcher']: 'rocket', [A + 'siri.launcher']: 'microphone',
  [A + 'Preview']: 'image', [A + 'QuickTimePlayerX']: 'play-circle', [A + 'ScreenSharing']: 'monitor',
  [A + 'screenshot.launcher']: 'selection-plus', [A + 'ScriptEditor2']: 'scroll', [A + 'shortcuts']: 'stack',
  [A + 'Stickies']: 'note-blank', [A + 'SystemProfiler']: 'info', [A + 'Terminal']: 'terminal-window',
  [A + 'TextEdit']: 'file-text', [A + 'backup.launcher']: 'clock-counter-clockwise',
  [A + 'VoiceOverUtility']: 'person-arms-spread', [A + 'bootcampassistant']: 'windows-logo', [A + 'keychainaccess']: 'key',
  'com.google.Chrome': 'google-chrome-logo', 'org.mozilla.firefox': 'globe', 'com.microsoft.edgemac': 'globe-hemisphere-west',
  'com.spotify.client': 'spotify-logo', 'com.hnc.Discord': 'discord-logo', 'com.tinyspeck.slackmacgap': 'slack-logo',
  'net.whatsapp.WhatsApp': 'whatsapp-logo', 'ru.keepcoder.Telegram': 'telegram-logo', 'us.zoom.xos': 'video-conference',
  'com.microsoft.Word': 'microsoft-word-logo', 'com.microsoft.Excel': 'microsoft-excel-logo',
  'com.microsoft.Powerpoint': 'microsoft-powerpoint-logo', 'com.microsoft.Outlook': 'microsoft-outlook-logo',
  'com.microsoft.teams2': 'microsoft-teams-logo', 'com.valvesoftware.steam': 'steam-logo',
  'com.roblox.RobloxPlayer': 'game-controller', 'com.mojang.minecraftlauncher': 'cube', 'com.figma.Desktop': 'figma-logo',
  'com.canva.CanvaDesktop': 'paint-brush', 'com.obsproject.obs-studio': 'record',
};
const LIVE_CALENDAR = A + 'iCal';

const CATS = [
  ['Social', /social-networking$/], ['Entertainment', /(entertainment|music|video|sports|games?)$/],
  ['Creativity', /(photography|graphics-design)$/], ['Productivity & Finance', /(productivity|finance|business)$/],
  ['Information & Reading', /(news|reference|education|books|weather|travel|medical|healthcare-fitness|lifestyle)$/],
  ['Utilities', /(utilities|developer-tools)$/],
];
// Apple's own category tags are missing or odd for these.
const FIXED = {
  Social: ['MobileSMS', 'FaceTime', 'AddressBook', 'mail'], Entertainment: ['Music', 'TV', 'podcasts', 'Chess', 'PhotoBooth'],
  Creativity: ['Photos', 'iMovieApp', 'garageband10', 'freeform'], 'Information & Reading': ['iBooksX', 'news', 'Dictionary', 'Maps', 'Safari', 'weather', 'stocks'],
  'Productivity & Finance': ['Notes', 'reminders', 'iCal', 'TextEdit', 'Preview', 'Stickies'],
  Utilities: ['systempreferences', 'AppStore', 'finder', 'calculator', 'findmy', 'Home', 'shortcuts', 'VoiceMemos'],
};
function category(id, tag, file) {
  for (const [cat, ids] of Object.entries(FIXED)) if (ids.some(i => A + i === id)) return cat;
  if (/\/Utilities\//.test(file)) return 'Utilities';
  if (/games$/.test(tag || '')) return 'Entertainment';
  return CATS.find(([, re]) => re.test(tag || ''))?.[0] || 'Other';
}

const DEFAULT_DOCK = ['finder', 'Safari', 'MobileSMS', 'mail', 'Maps', 'Photos', 'FaceTime', 'iCal', 'AddressBook',
  'reminders', 'Notes', 'TV', 'Music', 'podcasts', 'AppStore', 'systempreferences'].map(i => A + i);

const HOME = process.env.HOME || '/';
function places() {
  if (process.env.BLUSH_APPS) return { dirs: process.env.BLUSH_APPS.split(':'), extra: [] };
  return {
    dirs: ['/Applications', '/System/Applications', path.join(HOME, 'Applications')],
    extra: ['/System/Library/CoreServices/Finder.app', '/System/Cryptexes/App/System/Applications/Safari.app'],
  };
}

async function find(dir, depth, out) {
  let items;
  try { items = await fsp.readdir(dir, { withFileTypes: true }); } catch { return; }
  for (const e of items) {
    if (e.name[0] === '.') continue;
    const p = path.join(dir, e.name);
    if (e.name.endsWith('.app')) out.push(p);
    else if (depth > 0 && e.isDirectory()) await find(p, depth - 1, out);
  }
}

async function describe(file) {
  try {
    const info = parsePlist(await fsp.readFile(path.join(file, 'Contents/Info.plist')));
    const id = String(info.CFBundleIdentifier || '');
    if (id === 'com.techben.blush') return null;
    let icon = String(info.CFBundleIconFile || info.CFBundleIconName || '');
    if (icon && !path.extname(icon)) icon += '.icns';
    return {
      path: file, id, name: path.basename(file, '.app'), cat: category(id, info.LSApplicationCategoryType, file),
      icon: icon && path.join(file, 'Contents/Resources', path.basename(icon)),
      glyph: Object.hasOwn(GLYPHS, id) ? GLYPHS[id] : '', live: id === LIVE_CALENDAR ? 'calendar' : '',
    };
  } catch { // iPad-style apps and half-deleted apps have no readable Info.plist
    return null;
  }
}

async function scan() {
  const { dirs, extra } = places();
  const files = [];
  for (const d of dirs) await find(d, 1, files);
  files.push(...extra);
  const seen = new Set(), list = [];
  for (const a of await Promise.all(files.map(describe))) {
    if (!a || seen.has(a.id || a.path)) continue;
    seen.add(a.id || a.path);
    list.push(a);
  }
  return list.sort((x, y) => x.name.localeCompare(y.name, undefined, { sensitivity: 'base' }));
}

const starterDock = list => DEFAULT_DOCK.map(id => list.find(a => a.id === id)?.path).filter(Boolean);

async function readIcon(app) {
  if (!app.icon) return null;
  try { return pngFromIcns(await fsp.readFile(app.icon)); } catch { return null; }
}

// `ps` prints each program's path; anything inside a .app counts as that app running.
function runningFrom(ps, list) {
  const lines = ps.split('\n');
  return list.filter(a => lines.some(l => l.startsWith(a.path + '/Contents/MacOS/'))).map(a => a.path);
}

module.exports = { scan, starterDock, readIcon, runningFrom, GLYPHS, category };
