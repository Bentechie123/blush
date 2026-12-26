'use strict';
const { app, BrowserWindow, Tray, Menu, ipcMain, screen, shell, dialog, globalShortcut, nativeImage } = require('electron');
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const { randomUUID } = require('crypto');
const { pathToFileURL } = require('url');
const cfgLib = require('./lib/config');
const appsLib = require('./lib/apps');
const weather = require('./lib/weather');
const makeMac = require('./lib/mac');
const GLYPHS = require('./glyphs.json');

const IS_MAC = process.platform === 'darwin';
if (process.env.BLUSH_DATA) app.setPath('userData', process.env.BLUSH_DATA);
if (!app.requestSingleInstanceLock()) app.exit(0);

const DATA = app.getPath('userData');
const CONFIG = path.join(DATA, 'config.json');
const mac = makeMac(DATA, IS_MAC ? undefined : () => '');

let cfg = cfgLib.load(CONFIG);
let apps = [];
let running = [];
let tray;
const win = {}; // dock, library, widgets, settings

// ---- saving and sharing settings ----
let saveTimer;
function saveNow() {
  clearTimeout(saveTimer);
  saveTimer = null;
  try { cfgLib.save(CONFIG, cfg); } catch (e) { console.error('save failed', e.message); }
}
function commit(next, sender) {
  const old = cfg;
  cfg = next;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveNow, 400);
  for (const w of Object.values(win)) {
    if (w && !w.isDestroyed() && w.webContents !== sender) w.webContents.send('state', state());
  }
  react(old);
}
const set = (keys, value, sender) => commit(cfgLib.setPath(cfg, keys, value), sender);

function react(old) {
  if (JSON.stringify(old.dock) !== JSON.stringify(cfg.dock) || old.showWidgets !== cfg.showWidgets) layout();
  if (old.library.hotkey !== cfg.library.hotkey) hotkey();
  if (old.library.columns !== cfg.library.columns || old.library.iconSize !== cfg.library.iconSize) sizeLibrary();
  if (old.login !== cfg.login) startup();
  if (old.hideAppleDock !== cfg.hideAppleDock) appleDock();
}
// Opens Blush with the Mac. Skipped when running from source, which would register plain Electron.
function startup() {
  if (IS_MAC && app.isPackaged && app.getLoginItemSettings().openAtLogin !== cfg.login) app.setLoginItemSettings({ openAtLogin: cfg.login });
}
// From Downloads, macOS runs apps out of a temporary folder, so starting with the Mac would break. Offer to move first.
async function settleIn() {
  if (!IS_MAC || !app.isPackaged || app.isInApplicationsFolder()) return false;
  app.focus({ steal: true });
  const { response } = await dialog.showMessageBox({
    message: 'Move Blush to your Applications folder?', detail: 'It needs to live there to start up with your Mac.',
    buttons: ['Move to Applications', 'Not Now'], defaultId: 0, cancelId: 1,
  });
  if (response !== 0) return false;
  try { return app.moveToApplicationsFolder(); } catch (e) { console.error('move', e.message); return false; }
}
function appleDock() {
  try {
    if (cfg.hideAppleDock) mac.hideDock(); else mac.restoreDock();
  } catch (e) {
    console.error('dock', e.message);
    cfg = cfgLib.setPath(cfg, ['hideAppleDock'], mac.isHidden());
    toast("Couldn't change the Apple Dock.");
  }
}
function toast(text) { if (alive('settings')) win.settings.webContents.send('toast', text); }

// What every window needs in order to draw itself.
function state() {
  return {
    cfg, running, mac: IS_MAC, oldWallpaper: mac.hasOldWallpaper(),
    apps: apps.map(a => {
      const own = cfg.apps[a.path] || {};
      const glyph = own.glyph && Object.hasOwn(GLYPHS, own.glyph) ? own.glyph : a.glyph;
      return {
        path: a.path, id: a.id, cat: a.cat, realName: a.name, name: own.name || a.name, hidden: !!own.hidden,
        emoji: own.emoji || '', tint: own.tint || '', live: own.glyph ? '' : a.live, svg: GLYPHS[glyph] || '',
      };
    }),
  };
}
const pushState = () => { for (const w of Object.values(win)) if (w && !w.isDestroyed()) w.webContents.send('state', state()); };

// ---- windows ----
const alive = n => win[n] && !win[n].isDestroyed();
function open(name, opts) {
  const w = new BrowserWindow({
    show: false, ...opts,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, spellcheck: false, ...opts.webPreferences },
  });
  win[name] = w;
  w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  w.webContents.on('will-navigate', e => e.preventDefault());
  w.webContents.on('render-process-gone', (_, d) => { if (d.reason !== 'clean-exit' && !w.isDestroyed()) setTimeout(() => !w.isDestroyed() && w.reload(), 1000); });
  w.loadFile(path.join(__dirname, 'ui', name + '.html'));
  return w;
}
const OVERLAY = {
  frame: false, transparent: true, backgroundColor: '#00000000', hasShadow: false, resizable: false, movable: false,
  minimizable: false, maximizable: false, fullscreenable: false, skipTaskbar: true, roundedCorners: false,
  ...(IS_MAC ? { type: 'panel' } : {}),
};
function everywhere(w) {
  if (!IS_MAC) return;
  w.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: false, skipTransformProcessType: true });
  w.setHiddenInMissionControl(true);
}
function clickThrough(w, on) {
  if (IS_MAC) w.setIgnoreMouseEvents(on, { forward: true });
}

function dockBounds() {
  const a = screen.getPrimaryDisplay().workArea;
  const deep = Math.ceil(cfg.dock.size * cfg.dock.magnify / 100) + 78;
  if (cfg.dock.position === 'bottom') return { x: a.x, y: a.y + a.height - deep, width: a.width, height: deep };
  const width = deep + 130; // room for the name label beside the icon
  return { x: cfg.dock.position === 'left' ? a.x : a.x + a.width - width, y: a.y, width, height: a.height };
}
function layout() {
  if (cfg.dock.show) {
    if (!alive('dock')) {
      const w = open('dock', { ...OVERLAY, ...dockBounds(), focusable: false });
      w.setAlwaysOnTop(true, 'floating');
      everywhere(w);
      clickThrough(w, true);
      w.once('ready-to-show', () => w.showInactive());
    } else win.dock.setBounds(dockBounds());
  } else if (alive('dock')) { win.dock.destroy(); win.dock = null; }

  const area = screen.getPrimaryDisplay().workArea;
  if (cfg.showWidgets) {
    if (!alive('widgets')) {
      const w = open('widgets', { ...OVERLAY, ...area });
      // One step under normal windows: above the wallpaper and desktop icons, below everything else.
      if (IS_MAC) w.setAlwaysOnTop(true, 'normal', -1);
      everywhere(w);
      clickThrough(w, true);
      w.once('ready-to-show', () => w.showInactive());
    } else win.widgets.setBounds(area);
  } else if (alive('widgets')) { win.widgets.destroy(); win.widgets = null; }
}

function librarySize() {
  const a = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea;
  const width = Math.min(a.width - 40, Math.max(640, cfg.library.columns * (cfg.library.iconSize + 46) + 56));
  const height = Math.min(a.height - 60, 640);
  return { width, height, x: Math.round(a.x + (a.width - width) / 2), y: Math.round(a.y + (a.height - height) / 2.6) };
}
function sizeLibrary() { if (alive('library')) win.library.setBounds(librarySize()); }
function makeLibrary() {
  const w = open('library', {
    ...OVERLAY, transparent: !IS_MAC, hasShadow: true, roundedCorners: true, ...librarySize(),
    ...(IS_MAC ? { vibrancy: 'fullscreen-ui', visualEffectState: 'active' } : {}),
  });
  w.setAlwaysOnTop(true, 'pop-up-menu');
  if (IS_MAC) w.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true, skipTransformProcessType: true });
  w.on('blur', () => { if (!menuOpen) hideLibrary(); });
}
let hiddenAt = 0;
let menuOpen = false;
function hideLibrary() {
  if (!alive('library') || !win.library.isVisible()) return;
  win.library.hide();
  hiddenAt = Date.now();
}
function toggleLibrary() {
  if (!alive('library')) makeLibrary();
  if (win.library.isVisible()) return hideLibrary();
  // Clicking the dock button first blurs the panel, which hides it; don't pop it straight back open.
  if (Date.now() - hiddenAt < 250) return;
  sizeLibrary();
  win.library.webContents.send('open');
  win.library.show();
  win.library.focus();
  rescan();
}
function openSettings(pane) {
  if (!alive('settings')) {
    const w = open('settings', {
      width: 920, height: 680, minWidth: 760, minHeight: 520, title: 'Blush',
      titleBarStyle: 'hiddenInset', trafficLightPosition: { x: 18, y: 18 }, fullscreenable: false,
    });
    w.once('ready-to-show', () => { w.show(); app.focus({ steal: true }); if (pane) w.webContents.send('pane', pane); });
    w.on('closed', () => { win.settings = null; });
    return;
  }
  win.settings.show();
  app.focus({ steal: true });
  if (pane) win.settings.webContents.send('pane', pane);
}

function hotkey() {
  globalShortcut.unregisterAll();
  const k = cfg.library.hotkey;
  if (k === 'off') return;
  let ok = false;
  try { ok = globalShortcut.register(k, toggleLibrary); } catch {}
  if (!ok) toast('Another app already uses that shortcut. Pick a different one.');
}

// ---- apps ----
let scanning = null;
function rescan() {
  scanning ??= appsLib.scan().then(list => {
    const changed = JSON.stringify(list) !== JSON.stringify(apps);
    apps = list;
    if (cfg.dock.apps === null && list.length) commit(cfgLib.setPath(cfg, ['dock', 'apps'], appsLib.starterDock(list)));
    if (changed) pushState();
  }).catch(e => console.error('scan', e.message)).finally(() => { scanning = null; });
  return scanning;
}
function watchRunning() {
  if (!cfg.dock.show || !cfg.dock.dots) return;
  execFile('ps', ['-axo', 'comm='], { maxBuffer: 4e6 }, (err, out) => {
    if (err) return;
    const now = appsLib.runningFrom(out, apps);
    if (now.join() === running.join()) return;
    running = now;
    if (alive('dock')) win.dock.webContents.send('state', state());
  });
}
async function launch(file) {
  const a = apps.find(x => x.path === file);
  if (!a) return;
  hideLibrary();
  const problem = await shell.openPath(a.path);
  if (problem) {
    dialog.showMessageBox({ message: `Couldn't open ${a.name}`, detail: problem });
    return rescan();
  }
  commit(cfgLib.setPath(cfg, ['launches', a.path], (cfg.launches[a.path] || 0) + 1));
  setTimeout(watchRunning, 1500);
}
const icons = new Map();
async function icon(file) {
  const a = apps.find(x => x.path === file);
  if (!a) return '';
  if (!icons.has(file)) {
    icons.set(file, (async () => {
      const png = await appsLib.readIcon(a);
      let img = png ? nativeImage.createFromBuffer(png) : null;
      if ((!img || img.isEmpty()) && IS_MAC) {
        img = await nativeImage.createThumbnailFromPath(a.path, { width: 256, height: 256 }).catch(() => null)
          || await app.getFileIcon(a.path).catch(() => null);
      }
      if (!img || img.isEmpty()) return '';
      return (img.getSize().width > 256 ? img.resize({ width: 256, quality: 'best' }) : img).toDataURL();
    })());
  }
  return icons.get(file);
}

// ---- right-click menus ----
function popup(items, sender) {
  menuOpen = true;
  Menu.buildFromTemplate(items).popup({
    window: BrowserWindow.fromWebContents(sender) || undefined,
    callback: () => { menuOpen = false; if (alive('library') && win.library.isVisible() && !win.library.isFocused()) hideLibrary(); },
  });
}
function appMenu(file) {
  const a = apps.find(x => x.path === file);
  if (!a) return null;
  const list = cfg.dock.apps || [], inDock = list.includes(file);
  return [
    { label: `Open ${cfg.apps[file]?.name || a.name}`, click: () => launch(file) },
    { type: 'separator' },
    { label: inDock ? 'Remove from Dock' : 'Add to Dock', click: () => set(['dock', 'apps'], inDock ? list.filter(p => p !== file) : [...list, file]) },
    { label: 'Change Icon…', click: () => { hideLibrary(); openSettings('apps:' + file); } },
    { label: 'Show in Finder', click: () => { hideLibrary(); shell.showItemInFolder(file); } },
  ];
}
function widgetMenu(id) {
  const w = cfg.widgets.find(x => x.id === id);
  if (!w) return null;
  const edit = patch => set(['widgets'], cfg.widgets.map(x => (x.id === id ? { ...x, ...patch } : x)));
  return [
    ...[['s', 'Small'], ['m', 'Medium'], ['l', 'Large']].map(([size, label]) => ({ label, type: 'radio', checked: w.size === size, click: () => edit({ size }) })),
    { type: 'separator' },
    { label: 'Edit Widget…', click: () => openSettings('widgets:' + id) },
    { label: 'Duplicate', click: () => set(['widgets'], [...cfg.widgets, { ...w, id: randomUUID(), x: w.x + 24, y: w.y + 24 }]) },
    { label: 'Lock All Widgets', type: 'checkbox', checked: cfg.lockWidgets, click: () => set(['lockWidgets'], !cfg.lockWidgets) },
    { type: 'separator' },
    { label: 'Remove', click: () => set(['widgets'], cfg.widgets.filter(x => x.id !== id)) },
  ];
}
const dockMenu = () => [
  { label: 'Dock Settings…', click: () => openSettings('dock') },
  { label: 'Magnification', type: 'checkbox', checked: cfg.dock.magnify > 100, click: () => set(['dock', 'magnify'], cfg.dock.magnify > 100 ? 100 : 150) },
];

// ---- messages from the windows (only our own pages may send them) ----
const HOME_URL = pathToFileURL(path.join(__dirname, 'ui') + path.sep).href;
const trusted = e => (e.senderFrame?.url || '').startsWith(HOME_URL);
const handle = (name, fn) => ipcMain.handle(name, (e, ...a) => { if (!trusted(e)) throw new Error('blocked'); return fn(e.sender, ...a); });

handle('state', () => state());
handle('set', (s, keys, value) => { set(keys, value, s); return state(); });
handle('icon', (_, file) => icon(file));
handle('glyphs', () => GLYPHS);
handle('launch', (_, file) => launch(file));
handle('library', () => toggleLibrary());
handle('hide-library', () => hideLibrary());
handle('settings', (_, pane) => openSettings(pane));
handle('trash', () => shell.openPath(path.join(app.getPath('home'), '.Trash')));
handle('hit', (s, over) => { const w = BrowserWindow.fromWebContents(s); if (w === win.dock || w === win.widgets) clickThrough(w, !over); });
handle('menu', (s, kind, id) => {
  const m = kind === 'app' ? appMenu(id) : kind === 'widget' ? widgetMenu(id) : dockMenu();
  if (m) popup(m, s);
});
// First empty spot on the desktop, scanning down each column.
function freeSpot(size) {
  const k = cfg.look.widgetScale / 100, area = screen.getPrimaryDisplay().workArea, step = 174 * k;
  const dims = z => [(z === 's' ? 158 : 332) * k, (z === 'l' ? 332 : 158) * k];
  const [w, h] = dims(size);
  const taken = cfg.widgets.map(o => [o.x, o.y, ...dims(o.size)]);
  for (let x = 20; x + w <= area.width; x += step) {
    for (let y = 20; y + h <= area.height; y += step) {
      if (taken.every(([X, Y, W, H]) => x >= X + W || X >= x + w || y >= Y + H || Y >= y + h)) return { x, y };
    }
  }
  const n = cfg.widgets.length % 8;
  return { x: 60 + n * 28, y: 60 + n * 28 };
}
handle('add-widget', (_, kind) => {
  const size = ['note', 'greeting'].includes(kind) ? 'm' : 's';
  const w = cfgLib.widget({ kind, size, ...freeSpot(size) });
  if (w) commit(cfgLib.setPath(cfg, ['widgets'], [...cfg.widgets, w]));
  return w?.id;
});
handle('city', async (_, q) => {
  try { return { ok: true, list: await weather.findCity(String(q).slice(0, 80)) }; } catch { return { ok: false }; }
});

const wx = new Map();
handle('weather', async (_, lat, lon) => {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  const key = [lat, lon, cfg.units].join();
  const hit = wx.get(key);
  if (hit && Date.now() - hit.at < 15 * 60e3) return hit.data;
  try {
    const data = await weather.forecast(lat, lon, cfg.units);
    wx.set(key, { at: Date.now(), data });
    return data;
  } catch { return hit?.data || null; } // offline: yesterday's news beats an empty box
});

const PICS = [{ name: 'Pictures', extensions: ['jpg', 'jpeg', 'png', 'heic', 'webp', 'gif', 'tiff'] }];
async function choosePicture() {
  const r = await dialog.showOpenDialog(win.settings, { properties: ['openFile'], filters: PICS });
  return r.canceled ? null : r.filePaths[0];
}
// Keeps a small copy, so the widget survives the original being moved.
async function shrink(file) {
  let img = nativeImage.createFromPath(file);
  if (img.isEmpty() && IS_MAC) img = await nativeImage.createThumbnailFromPath(file, { width: 1400, height: 1400 });
  if (img.isEmpty()) throw new Error('unreadable');
  const { width, height } = img.getSize();
  if (Math.max(width, height) > 1400) img = img.resize(width > height ? { width: 1400 } : { height: 1400 });
  return img;
}
const PHOTOS = path.join(DATA, 'photos');
handle('photo', async (_, id) => {
  const file = await choosePicture();
  if (!file) return null;
  try {
    const img = await shrink(file);
    fs.mkdirSync(PHOTOS, { recursive: true });
    const name = randomUUID() + '.jpg';
    fs.writeFileSync(path.join(PHOTOS, name), img.toJPEG(88));
    set(['widgets'], cfg.widgets.map(w => (w.id === id ? { ...w, photo: name } : w)));
    return 'ok';
  } catch { return "Blush couldn't read that picture. Try a JPG or PNG."; }
});
handle('photo-data', async (_, name) => {
  try { return 'data:image/jpeg;base64,' + (await fs.promises.readFile(path.join(PHOTOS, path.basename(name)))).toString('base64'); } catch { return ''; }
});
function sweepPhotos() { // forget pictures no widget uses any more
  try {
    const used = new Set(cfg.widgets.map(w => w.photo));
    for (const f of fs.readdirSync(PHOTOS)) if (!used.has(f)) fs.unlinkSync(path.join(PHOTOS, f));
  } catch {}
}

const WALL = /^wallpaper-\d+\.png$/;
handle('screen', () => {
  const d = screen.getPrimaryDisplay();
  return { width: Math.round(d.size.width * d.scaleFactor), height: Math.round(d.size.height * d.scaleFactor) };
});
handle('wallpaper', (_, bytes) => {
  try {
    const file = path.join(DATA, `wallpaper-${Date.now()}.png`); // macOS caches by name, so always use a new one
    fs.writeFileSync(file, Buffer.from(bytes));
    mac.setWallpaper(file);
    for (const f of fs.readdirSync(DATA)) if (WALL.test(f) && path.join(DATA, f) !== file) fs.unlinkSync(path.join(DATA, f));
    return state();
  } catch (e) { console.error('wallpaper', e.message); return null; }
});
handle('own-wallpaper', async () => {
  const file = await choosePicture();
  if (!file) return state();
  try { mac.setWallpaper(file); return state(); } catch (e) { console.error('wallpaper', e.message); return null; }
});
handle('restore-wallpaper', () => { try { return mac.restoreWallpaper() ? state() : null; } catch { return null; } });
handle('storage', async () => {
  try {
    const d = await fs.promises.statfs(app.getPath('home'));
    return { total: d.blocks * d.bsize, free: d.bavail * d.bsize };
  } catch { return null; }
});
handle('quit', () => app.quit());

// ---- start and stop ----
function menus() {
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: 'Blush', submenu: [{ label: 'Settings…', accelerator: 'Command+,', click: () => openSettings() }, { type: 'separator' }, { role: 'quit' }] },
    { role: 'editMenu' }, { role: 'windowMenu' },
  ]));
  const img = nativeImage.createFromPath(path.join(__dirname, 'assets', 'trayTemplate.png'));
  tray = new Tray(img);
  tray.setToolTip('Blush');
  const build = () => Menu.buildFromTemplate([
    { label: 'Open App Library', click: toggleLibrary },
    { label: 'Settings…', click: () => openSettings() },
    { type: 'separator' },
    { label: 'Show Dock', type: 'checkbox', checked: cfg.dock.show, click: () => set(['dock', 'show'], !cfg.dock.show) },
    { label: 'Show Widgets', type: 'checkbox', checked: cfg.showWidgets, click: () => set(['showWidgets'], !cfg.showWidgets) },
    { type: 'separator' },
    { label: 'Quit Blush', click: () => app.quit() },
  ]);
  const show = () => tray.popUpContextMenu(build());
  tray.on('click', show);
  tray.on('right-click', show);
}

app.on('second-instance', () => openSettings());
app.on('activate', () => { if (app.isReady()) openSettings(); });
app.on('window-all-closed', () => {});
app.on('before-quit', saveNow);
app.on('will-quit', () => {
  globalShortcut.unregisterAll();
  try { mac.restoreDock(); } catch (e) { console.error('dock', e.message); } // never leave her without a Dock
});
for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => app.quit());

app.whenReady().then(async () => {
  if (IS_MAC) app.dock?.hide();
  if (await settleIn()) return; // the moved copy is taking over
  startup();
  menus();
  sweepPhotos();
  appleDock();
  await rescan();
  layout();
  makeLibrary();
  hotkey();
  watchRunning();
  setInterval(watchRunning, 4000);
  setInterval(rescan, 5 * 60e3);
  for (const ev of ['display-metrics-changed', 'display-added', 'display-removed']) screen.on(ev, () => { layout(); sizeLibrary(); });
  if (!cfg.welcomed) {
    openSettings();
    set(['welcomed'], true);
  }
});
