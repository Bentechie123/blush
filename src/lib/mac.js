'use strict';
// The few places Blush touches macOS itself. Every change keeps a backup so it can be put back.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const SET_WALL = `ObjC.import('AppKit');
function run(a) {
  const ws = $.NSWorkspace.sharedWorkspace, screens = $.NSScreen.screens, url = $.NSURL.fileURLWithPath(a[0]);
  for (let i = 0; i < screens.count; i++)
    if (!ws.setDesktopImageURLForScreenOptionsError(url, screens.objectAtIndex(i), $.NSDictionary.dictionary, null))
      throw new Error('macOS refused the picture');
}`;
const GET_WALL = `ObjC.import('AppKit');
function run() {
  const url = $.NSWorkspace.sharedWorkspace.desktopImageURLForScreen($.NSScreen.mainScreen);
  return ObjC.unwrap(url.path) || '';
}`;

module.exports = function mac(dir, run = (cmd, args) => execFileSync(cmd, args, { encoding: 'utf8', timeout: 15000, stdio: ['ignore', 'pipe', 'pipe'] })) {
  const dockFile = path.join(dir, 'apple-dock-backup.json');
  const wallFile = path.join(dir, 'wallpaper-backup.json');
  const D = 'com.apple.dock';
  const read = key => { try { return run('defaults', ['read', D, key]).trim(); } catch { return null; } };
  const put = (key, type, value) => {
    if (value === null) { try { run('defaults', ['delete', D, key]); } catch {} } else run('defaults', ['write', D, key, type, value]);
  };
  const json = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
  const isHidden = () => fs.existsSync(dockFile);

  return {
    isHidden,
    hideDock() {
      if (!isHidden()) {
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(dockFile, JSON.stringify({ autohide: read('autohide'), delay: read('autohide-delay') }));
      } else if (read('autohide') === '1' && read('autohide-delay') === '1000') return;
      put('autohide', '-bool', 'true');
      put('autohide-delay', '-float', '1000');
      run('killall', ['Dock']);
    },
    restoreDock() {
      if (!isHidden()) return;
      const old = json(dockFile) || { autohide: null, delay: null };
      put('autohide', '-bool', old.autohide === null ? null : old.autohide === '1' ? 'true' : 'false');
      put('autohide-delay', '-float', old.delay);
      run('killall', ['Dock']);
      fs.unlinkSync(dockFile);
    },
    setWallpaper(file) {
      if (!fs.existsSync(wallFile)) {
        const old = run('osascript', ['-l', 'JavaScript', '-e', GET_WALL]).trim();
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(wallFile, JSON.stringify({ path: old }));
      }
      run('osascript', ['-l', 'JavaScript', '-e', SET_WALL, file]);
    },
    hasOldWallpaper: () => !!json(wallFile)?.path,
    restoreWallpaper() {
      const old = json(wallFile)?.path;
      if (!old || !fs.existsSync(old)) return false;
      run('osascript', ['-l', 'JavaScript', '-e', SET_WALL, old]);
      fs.unlinkSync(wallFile);
      return true;
    },
  };
};
