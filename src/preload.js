'use strict';
const { contextBridge, ipcRenderer } = require('electron');
const call = name => (...a) => ipcRenderer.invoke(name, ...a);
const EVENTS = ['state', 'open', 'pane', 'toast'];
contextBridge.exposeInMainWorld('api', {
  ...Object.fromEntries(['state', 'set', 'icon', 'glyphs', 'launch', 'library', 'settings', 'trash', 'hit', 'menu', 'city',
    'weather', 'photo', 'screen', 'wallpaper', 'storage', 'quit'].map(n => [n, call(n)])),
  hideLibrary: call('hide-library'), addWidget: call('add-widget'), photoData: call('photo-data'),
  ownWallpaper: call('own-wallpaper'), restoreWallpaper: call('restore-wallpaper'),
  on: (name, fn) => { if (EVENTS.includes(name)) ipcRenderer.on(name, (_, data) => fn(data)); },
});
