'use strict';
{
  const PANES = [['look', 'Look', 'palette'], ['widgets', 'Widgets', 'squares-four'], ['dock', 'Dock', 'dots-three-outline'], ['library', 'App library', 'app-store-logo'],
    ['apps', 'Icons', 'flower'], ['wallpaper', 'Wallpaper', 'image'], ['general', 'General', 'gear-six']];
  const KINDS = { calendar: ['Calendar', 'calendar-blank'], weather: ['Weather', 'cloud-sun'], clock: ['Clock', 'clock'], battery: ['Battery', 'battery-high'], note: ['Note', 'note'],
    photo: ['Photo', 'image'], countdown: ['Countdown', 'hourglass-medium'], todo: ['To do', 'list-checks'], greeting: ['Greeting', 'hand-waving'], storage: ['Storage', 'hard-drive'] };
  // name, tint, widget colour, extra changes
  const PRESETS = [['Hot pink', '#ff2d92', '#ee7f97'], ['Bubblegum', '#ff8ac4', '#ffa9cf'], ['Cherry', '#e0193f', '#d9536b'], ['Peach', '#ff8f6b', '#f9a988'], ['Butter', '#f2b705', '#e3b23c'],
    ['Matcha', '#6fa34a', '#86a86a'], ['Ocean', '#0a84ff', '#5b9fe0'], ['Lagoon', '#12a5a0', '#4fb0ac'], ['Lavender', '#9b7bff', '#a893ea'], ['Grape', '#8a2be2', '#8d5bc0'],
    ['Midnight pink', '#ff4fa3', '#2b1a26', { iconStyle: 'dark', panelColor: '#1c1219', panelOpacity: 70, dockColor: '#1c1219', dockOpacity: 55 }],
    ['Clear glass', '#ff9ccb', '#ffffff', { iconStyle: 'clear', widgetOpacity: 26 }]];
  let S, G, pane = 'look', target = '', wall = 'dunes', glyphFind = '', appFind = '', cities = {};
  const box = $('#pane');
  const get = path => path.reduce((o, k) => o?.[k], S.cfg);
  const attr = path => esc(JSON.stringify(path));

  // ---- controls: each carries the setting it changes ----
  const row = (label, control, note) => `<div class="row"><div class="lab">${label}${note ? `<small>${note}</small>` : ''}</div>${control}</div>`;
  const range = (label, path, min, max, unit = '%', step = 1) => row(label, `<input type="range" aria-label="${label}" min="${min}" max="${max}" step="${step}" value="${get(path)}" data-set="${attr(path)}" data-unit="${unit}"><output>${get(path)}${unit}</output>`);
  const color = (label, path) => row(label, `<input type="color" aria-label="${label}" value="${esc(get(path))}" data-set="${attr(path)}">`);
  const toggle = (label, path, note) => row(label, `<input type="checkbox" role="switch" class="sw" aria-label="${label}" ${get(path) ? 'checked' : ''} data-set="${attr(path)}">`, note);
  const seg = (label, path, options) => row(label, `<div class="seg">${options.map(([v, t]) => `<button aria-pressed="${get(path) === v}" data-pick="${esc(JSON.stringify([path, v]))}">${t}</button>`).join('')}</div>`);

  const VIEWS = {
    look: () => `<div id="preview"><canvas></canvas><div class="pw" style="left:16px"></div><div class="pw" style="left:120px"></div><div class="pp"></div><div class="pd"></div></div>
      <div class="looks">${PRESETS.map((p, i) => `<button class="look" data-preset="${i}"><i style="background:linear-gradient(170deg,${mix(p[1], '#ffffff', .2)},${p[1]})"></i><span>${p[0]}</span></button>`).join('')}</div>
      <div class="btns"><button class="btn go" data-act="surprise">Surprise me</button><button class="btn" data-act="save-look">Save this look</button>${S.cfg.hideAppleDock ? '' : `<button class="btn" data-pick="${esc('[["hideAppleDock"],true]')}">Hide the Apple Dock</button>`}</div>
      ${S.cfg.looks.length ? `<h2>Saved looks</h2><div class="looks">${S.cfg.looks.map((l, i) => `<div class="look"><button aria-label="Use ${esc(l.name)}" data-saved="${i}"><i style="display:block;background:${l.look.tint}"></i></button><span>${esc(l.name)}</span><button class="x" aria-label="Delete ${esc(l.name)}" data-unsave="${i}">×</button></div>`).join('')}</div>` : ''}
      <h2>Icons</h2>
      ${seg('Style', ['look', 'iconStyle'], [['tinted', 'Tinted'], ['light', 'Light'], ['dark', 'Dark'], ['clear', 'Clear'], ['original', 'Original']])}
      ${color('Icon colour', ['look', 'tint'])}${color('Symbol colour', ['look', 'glyph'])}
      ${range('Symbol size', ['look', 'glyphSize'], 30, 85)}${range('Roundness', ['look', 'radius'], 0, 50)}${range('Gradient', ['look', 'gradient'], 0, 100)}
      ${toggle('Glass shine', ['look', 'shine'])}${toggle('Shadow', ['look', 'shadow'])}
      <h2>Widgets</h2>
      ${color('Widget colour', ['look', 'widgetColor'])}${color('Text colour', ['look', 'widgetText'])}
      ${range('Strength', ['look', 'widgetOpacity'], 10, 100)}${range('Corner size', ['look', 'widgetRadius'], 0, 60, 'px')}${range('Widget size', ['look', 'widgetScale'], 70, 160)}
      <h2>Dock and app library</h2>
      ${color('Dock colour', ['look', 'dockColor'])}${range('Dock strength', ['look', 'dockOpacity'], 0, 100)}
      ${color('Library colour', ['look', 'panelColor'])}${range('Library strength', ['look', 'panelOpacity'], 0, 100)}
      <h2>Lettering</h2>${seg('Font', ['look', 'font'], [['system', 'System'], ['rounded', 'Rounded'], ['serif', 'Serif'], ['mono', 'Typewriter']])}`,

    widgets: () => `<h1>Widgets</h1><div class="kinds">${Object.entries(KINDS).map(([k, [n, i]]) => `<button data-add="${k}">${svg(G[i])}${n}</button>`).join('')}</div>
      <p style="margin-top:12px">Click one to put it on your desktop. Drag it to move it, or right-click it to change its size.</p>
      ${toggle('Show widgets', ['showWidgets'])}${toggle('Lock in place', ['lockWidgets'])}${seg('Temperature', ['units'], [['F', '°F'], ['C', '°C']])}
      <h2>On your desktop</h2>${S.cfg.widgets.map((w, i) => widgetCard(w, i)).join('') || '<p>No widgets yet.</p>'}`,

    dock: () => {
      const list = (S.cfg.dock.apps || []).map(p => S.apps.find(a => a.path === p)).filter(Boolean);
      return `<h1>Dock</h1>${toggle('Show the Blush dock', ['dock', 'show'])}
      ${toggle('Hide the Apple Dock', ['hideAppleDock'], 'It comes back when you quit Blush or turn this off.')}
      ${seg('Position', ['dock', 'position'], [['left', 'Left'], ['bottom', 'Bottom'], ['right', 'Right']])}
      ${range('Icon size', ['dock', 'size'], 24, 96, 'px')}${range('Magnification', ['dock', 'magnify'], 100, 220)}${range('Spacing', ['dock', 'gap'], 0, 24, 'px')}
      ${toggle('Show names', ['dock', 'labels'])}${toggle('Dots under open apps', ['dock', 'dots'])}${toggle('Trash', ['dock', 'trash'])}
      <h2>Apps in the dock</h2><p>You can also drag icons around in the dock itself. To add one, right-click it in the app library.</p>
      <div class="list">${list.map((a, i) => `<div><span data-tile="${esc(a.path)}"></span><span class="n">${esc(a.name)}</span>
        <button class="mini" data-move="${i},-1" aria-label="Move ${esc(a.name)} earlier" ${i ? '' : 'disabled'}>↑</button><button class="mini" data-move="${i},1" aria-label="Move ${esc(a.name)} later" ${i < list.length - 1 ? '' : 'disabled'}>↓</button><button class="mini" data-drop="${i}" aria-label="Remove ${esc(a.name)}">×</button></div>`).join('')}</div>`;
    },

    library: () => `<h1>App library</h1><p>All your apps in one glass panel. Start typing to search, then press Return.</p>
      <div class="btns"><button class="btn go" data-act="open-library">Open it</button></div>
      ${row('Keyboard shortcut', `<select id="hotkey" aria-label="Keyboard shortcut" data-set="${attr(['library', 'hotkey'])}">${[['Alt+Space', '⌥ Space'], ['Control+Alt+Space', '⌃⌥ Space'], ['Command+Shift+A', '⇧⌘ A'], ['Command+Shift+Space', '⇧⌘ Space'], ['off', 'None']].map(([v, t]) => `<option value="${v}" ${S.cfg.library.hotkey === v ? 'selected' : ''}>${t}</option>`).join('')}</select>`)}
      ${range('Apps per row', ['library', 'columns'], 4, 10, '')}${range('Icon size', ['library', 'iconSize'], 36, 96, 'px')}${toggle('Most-used apps on top', ['library', 'suggestions'])}`,

    apps: () => (target && S.apps.some(a => a.path === target) ? appEditor() : `<h1>Icons</h1><input id="appfind" type="text" class="find" placeholder="Find an app" aria-label="Find an app" value="${esc(appFind)}"><div class="apps"></div>`),

    wallpaper: () => `<h1>Wallpaper</h1><p>Painted in your icon colour, sized for your screen.</p>
      <div class="walls">${Object.entries(WALLS).map(([k, [n]]) => `<button aria-pressed="${wall === k}" data-wall="${k}"><canvas></canvas><span>${n}</span></button>`).join('')}</div>
      <div class="btns"><button class="btn go" data-act="wallpaper">Use this wallpaper</button><button class="btn" data-act="own-wallpaper">Use my own picture…</button>${S.oldWallpaper ? '<button class="btn" data-act="old-wallpaper">Bring back my old one</button>' : ''}</div>
      <p>If you use more than one desktop space, set it again in each one.</p>`,

    general: () => `<h1>General</h1>${toggle('Start up with my Mac', ['login'], 'Blush opens by itself every time you turn on your MacBook.')}
      ${row('Hidden apps', `<button class="btn" data-act="unhide" ${S.apps.some(a => a.hidden) ? '' : 'disabled'}>Show them all again</button>`)}
      ${row('Reset the look', '<button class="btn" data-act="reset">Back to hot pink</button>', 'Keeps your widgets, dock apps and saved looks.')}
      ${row('Quit Blush', '<button class="btn" data-act="quit">Quit</button>', 'Your Apple Dock comes right back.')}
      <h2>Good to know</h2><p>Blush lives in the menu bar at the top of your screen. It recolours icons inside its own dock and library; macOS doesn’t let apps repaint Finder or the Apple Dock.</p>
      <p>Weather comes from Open-Meteo, which is sent only the city you pick. Symbols are by Phosphor Icons.</p>`,
  };

  function widgetCard(w, i) {
    const [name] = KINDS[w.kind];
    const text = (label, k, ph) => row(label, `<input type="text" id="w-${k}-${esc(w.id)}" aria-label="${label}" placeholder="${ph}" value="${esc(w[k])}" data-w="${i}" data-k="${k}">`);
    const extra = {
      weather: () => row(w.lat === null ? 'City' : `City: ${esc(w.text)}`, `<input type="text" id="city-${i}" aria-label="City" placeholder="Type a city, press Return" data-city="${i}">`) +
        (cities[w.id] ? `<div class="btns">${cities[w.id].map((c, n) => `<button class="btn" data-choose="${i},${n}">${esc(c.name)}${c.where ? `, ${esc(c.where)}` : ''}</button>`).join('') || '<p>No city by that name. Check the spelling.</p>'}</div>` : ''),
      clock: () => row('Face', `<div class="seg">${[['analog', 'Hands'], ['digital', 'Numbers']].map(([v, t]) => `<button aria-pressed="${w.face === v}" data-w="${i}" data-k="face" data-v="${v}">${t}</button>`).join('')}</div>`),
      photo: () => row('Picture', `<button class="btn" data-photo="${esc(w.id)}">Choose…</button>`),
      countdown: () => text('Name', 'title', 'Birthday') + row('Date', `<input type="date" aria-label="Date" value="${esc(w.date)}" data-w="${i}" data-k="date">`),
      greeting: () => text('Your name', 'title', 'Name') + text('Message', 'text', 'Shows the date if empty'),
      todo: () => text('Title', 'title', 'To do'),
    }[w.kind]?.() || '';
    return `<div class="card ${target === w.id ? 'lit' : ''}" data-card="${esc(w.id)}">
      <div class="row"><strong class="lab">${name}</strong><div class="seg">${[['s', 'Small'], ['m', 'Medium'], ['l', 'Large']].map(([v, t]) => `<button aria-pressed="${w.size === v}" data-w="${i}" data-k="size" data-v="${v}">${t}</button>`).join('')}</div>
      <input type="color" aria-label="${name} colour" title="Its own colour" value="${esc(w.color || S.cfg.look.widgetColor)}" data-w="${i}" data-k="color">${w.color ? `<button class="btn" data-w="${i}" data-k="color" data-v="">Match others</button>` : ''}
      <button class="mini" data-remove="${i}" aria-label="Remove ${name}">×</button></div>${extra}</div>`;
  }

  function appEditor() {
    const a = S.apps.find(x => x.path === target), own = S.cfg.apps[target] || {};
    return `<div class="btns" style="margin-top:0"><button class="btn" data-act="all-icons">‹ All icons</button></div>
      <div class="hero"><span data-tile="${esc(a.path)}"></span><h1 style="margin:0">${esc(a.name)}</h1></div>
      ${row('Name', `<input type="text" id="own-name" aria-label="Name" maxlength="60" placeholder="${esc(a.realName)}" value="${esc(own.name || '')}" data-own="name">`)}
      ${row('Colour', `<input type="color" aria-label="Colour" value="${esc(own.tint || S.cfg.look.tint)}" data-own="tint">${own.tint ? '<button class="btn" data-clear="tint">Match others</button>' : ''}`)}
      ${row('Emoji', `<input type="text" id="own-emoji" aria-label="Emoji" maxlength="16" style="width:90px" value="${esc(own.emoji || '')}" data-own="emoji">`, 'Used instead of a symbol. Press ⌃⌘Space for the emoji list.')}
      ${row('Show in the app library', `<input type="checkbox" role="switch" class="sw" aria-label="Show in the app library" ${own.hidden ? '' : 'checked'} data-act="hide">`)}
      <h2>Symbol</h2><input id="glyphfind" type="text" class="find" placeholder="Search ${Object.keys(G).length.toLocaleString()} symbols, like heart or star" aria-label="Search symbols" value="${esc(glyphFind)}"><div class="glyphs"></div>
      <div class="btns"><button class="btn" data-clear="*">Reset this icon</button></div>`;
  }

  // ---- drawing ----
  function draw(keepScroll = true) {
    const top = box.scrollTop, focus = document.activeElement?.id, caret = document.activeElement?.selectionStart, typed = document.activeElement?.value;
    applyLook(S.cfg.look);
    $('#side').innerHTML = PANES.map(([id, n, g]) => `<button data-pane="${id}" aria-current="${id === pane}">${svg(G[g])}${n}</button>`).join('');
    box.innerHTML = VIEWS[pane]();
    fill();
    box.scrollTop = keepScroll ? top : 0;
    const f = keepScroll && focus && document.getElementById(focus);
    if (f) { f.focus(); if (f.type === 'text') { f.value = typed; f.setSelectionRange(caret, caret); } }
  }
  function fill() {
    const { look } = S.cfg;
    for (const e of $$('[data-tile]', box)) { const a = S.apps.find(x => x.path === e.dataset.tile); if (a) e.replaceChildren(tile(a, look)); }
    if (pane === 'look') preview();
    if (pane === 'wallpaper') for (const b of $$('[data-wall]')) paintWall($('canvas', b), b.dataset.wall, look.tint, 560, 350);
    if ($('.apps')) fillApps();
    if ($('.glyphs')) fillGlyphs();
  }
  let previewWall = '';
  const wallCache = document.createElement('canvas');
  function preview() {
    const look = S.cfg.look, d = new Date();
    if (previewWall !== look.tint) { paintWall(wallCache, 'sunset', look.tint, 1200, 420); previewWall = look.tint; }
    const c = $('#preview canvas');
    if (c.width !== 1200 || c.dataset.of !== look.tint) { c.width = 1200; c.height = 420; c.getContext('2d').drawImage(wallCache, 0, 0); c.dataset.of = look.tint; }
    const [w1, w2] = $$('.pw');
    w1.innerHTML = `${esc(d.toLocaleDateString(undefined, { weekday: 'long' }))}<b>${d.getDate()}</b>${esc(d.toLocaleDateString(undefined, { month: 'long' }))}`;
    w2.innerHTML = `Weather<b>72°</b>Sunny`;
    const pick = ['Safari', 'Photos', 'iCal', 'Music', 'mail', 'MobileSMS', 'Notes', 'systempreferences'].map(i => S.apps.find(a => a.id === 'com.apple.' + i)).filter(Boolean);
    const list = pick.length >= 4 ? pick : S.apps.slice(0, 8);
    $('.pp').replaceChildren(...list.slice(0, 5).map(a => { const e = document.createElement('div'), n = document.createElement('span'); n.textContent = a.name; e.append(tile(a, look), n); return e; }));
    $('.pd').replaceChildren(...list.map(a => tile(a, look)));
  }
  function fillApps() {
    const t = appFind.trim().toLowerCase();
    $('.apps').replaceChildren(...S.apps.filter(a => (a.name + ' ' + a.realName).toLowerCase().includes(t)).map(a => {
      const b = document.createElement('button'), n = document.createElement('span');
      b.dataset.app = a.path;
      if (a.hidden) b.className = 'off';
      n.textContent = a.name;
      b.append(tile(a, S.cfg.look), n);
      return b;
    }));
  }
  function fillGlyphs() {
    const t = glyphFind.trim().toLowerCase().replace(/\s+/g, '-'), on = S.cfg.apps[target]?.glyph;
    const names = Object.keys(G).filter(n => n.includes(t));
    $('.glyphs').innerHTML = names.map(n => `<button title="${n}" aria-label="${n}" aria-pressed="${n === on}" data-glyph="${n}">${svg(G[n])}</button>`).join('') || '<p>No symbol by that name.</p>';
  }

  // ---- saving ----
  // Sliders and colour wells fire quickly; send the latest value only, and leave the control alone while it's held.
  const queue = new Map();
  let sending = false;
  async function flush() {
    if (sending) return;
    sending = true;
    while (queue.size) {
      const [k, v] = queue.entries().next().value;
      queue.delete(k);
      S = await api.set(JSON.parse(k), v);
    }
    sending = false;
    applyLook(S.cfg.look);
    fill();
  }
  const slide = (path, v) => { queue.set(JSON.stringify(path), v); return flush(); };
  const put = async (path, v, redraw = true) => { queue.delete(JSON.stringify(path)); S = await api.set(path, v); if (redraw) draw(); };
  const patchWidget = (i, patch, redraw) => put(['widgets'], S.cfg.widgets.map((w, n) => (n === i ? { ...w, ...patch } : w)), redraw);
  const own = (k, v, redraw) => put(['apps', target, k], v || undefined, redraw);

  let toastTimer;
  function toast(t) { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => e.classList.remove('on'), 3200); }

  box.addEventListener('input', e => {
    const t = e.target, d = t.dataset;
    if (t.id === 'glyphfind') { glyphFind = t.value; return fillGlyphs(); }
    if (t.id === 'appfind') { appFind = t.value; return fillApps(); }
    if (d.set && (t.type === 'range' || t.type === 'color')) {
      const path = JSON.parse(d.set);
      if (t.type === 'range') t.nextElementSibling.textContent = t.value + d.unit;
      slide(path, t.type === 'range' ? +t.value : t.value);
    } else if (d.own === 'tint') slide(['apps', target, 'tint'], t.value);
    else if (d.own) own(d.own, t.value, false).then(fill);
    else if (d.w && t.type === 'text') patchWidget(+d.w, { [d.k]: t.value }, false);
  });
  box.addEventListener('change', e => {
    const t = e.target, d = t.dataset;
    if (t.type === 'checkbox' && d.set) put(JSON.parse(d.set), t.checked);
    else if (t.tagName === 'SELECT') put(JSON.parse(d.set), t.value);
    else if (d.act === 'hide') own('hidden', !t.checked);
    else if (d.own === 'tint') own('tint', t.value);
    else if (d.w && (t.type === 'date' || t.type === 'color')) patchWidget(+d.w, { [d.k]: t.value });
  });
  box.addEventListener('keydown', async e => {
    const i = e.target.dataset.city;
    if (i === undefined || e.key !== 'Enter' || e.isComposing || !e.target.value.trim()) return;
    const w = S.cfg.widgets[i], r = await api.city(e.target.value);
    if (!r.ok) return toast("Couldn't look that up. Check your internet.");
    cities = { [w.id]: r.list };
    draw();
  });

  const ACT = {
    surprise() {
      const h = Math.random() * 360, dark = Math.random() < .2;
      const tint = hsl(h, .85, .56), styles = ['tinted', 'tinted', 'tinted', 'light', 'clear'];
      return put(['look'], { ...S.cfg.look, tint, widgetColor: dark ? hsl(h, .3, .16) : hsl((h + 12) % 360, .6, .62), widgetText: '#ffffff', glyph: '#ffffff', iconStyle: dark ? 'dark' : styles[Math.random() * 5 | 0],
        radius: 16 + Math.random() * 34 | 0, gradient: Math.random() * 90 | 0, panelColor: hsl(h, .2, .28) });
    },
    'save-look': () => put(['looks'], [...S.cfg.looks, { name: `My look ${S.cfg.looks.length + 1}`, look: S.cfg.look }]).then(() => toast('Saved')),
    'open-library': () => api.library(),
    'all-icons': () => { target = ''; draw(false); },
    async wallpaper(b) {
      b.disabled = true;
      b.textContent = 'Painting…';
      const { width, height } = await api.screen(), c = document.createElement('canvas');
      paintWall(c, wall, S.cfg.look.tint, width, height);
      const blob = await new Promise(r => c.toBlob(r, 'image/png'));
      done(await api.wallpaper(new Uint8Array(await blob.arrayBuffer())), 'Wallpaper set');
    },
    'own-wallpaper': async () => done(await api.ownWallpaper()),
    'old-wallpaper': async () => done(await api.restoreWallpaper(), 'Your old wallpaper is back'),
    unhide: async () => { for (const a of S.apps.filter(x => x.hidden)) S = await api.set(['apps', a.path, 'hidden'], undefined); draw(); },
    reset: () => put(['look'], {}).then(() => toast('Back to hot pink')),
    quit: () => api.quit(),
  };
  function done(s, message) { if (s) S = s; draw(); if (!s) toast("macOS wouldn't change the wallpaper. Try again."); else if (message) toast(message); }

  document.addEventListener('click', async e => {
    const b = e.target.closest('button');
    if (!b) return;
    const d = b.dataset;
    if (d.pane) { pane = d.pane; target = ''; draw(false); }
    else if (d.act && ACT[d.act]) ACT[d.act](b);
    else if (d.pick) put(...JSON.parse(d.pick));
    else if (d.preset) { const [, tint, widgetColor, extra] = PRESETS[d.preset]; put(['look'], { tint, widgetColor, font: S.cfg.look.font, widgetScale: S.cfg.look.widgetScale, ...extra }); }
    else if (d.saved) put(['look'], S.cfg.looks[d.saved].look);
    else if (d.unsave) put(['looks'], S.cfg.looks.filter((_, i) => i !== +d.unsave));
    else if (d.add) { target = await api.addWidget(d.add); S = await api.state(); draw(); $('.lit')?.scrollIntoView({ block: 'nearest' }); }
    else if (d.remove) put(['widgets'], S.cfg.widgets.filter((_, i) => i !== +d.remove));
    else if (d.choose) { const [i, n] = d.choose.split(',').map(Number), c = cities[S.cfg.widgets[i].id][n]; cities = {}; patchWidget(i, { text: c.name, lat: c.lat, lon: c.lon }); }
    else if (d.photo) { const r = await api.photo(d.photo); if (r && r !== 'ok') toast(r); S = await api.state(); draw(); }
    else if (d.v !== undefined && d.w) patchWidget(+d.w, { [d.k]: d.v });
    else if (d.move) { const [i, by] = d.move.split(',').map(Number), l = dockShown(); [l[i], l[i + by]] = [l[i + by], l[i]]; put(['dock', 'apps'], l); }
    else if (d.drop) put(['dock', 'apps'], dockShown().filter((_, i) => i !== +d.drop));
    else if (d.app) { target = d.app; glyphFind = ''; draw(false); }
    else if (d.glyph) { S = await api.set(['apps', target, 'emoji'], undefined); own('glyph', d.glyph); }
    else if (d.clear === '*') put(['apps', target], undefined);
    else if (d.clear) own(d.clear, undefined);
    else if (d.wall) { wall = d.wall; draw(); }
  });
  const dockShown = () => (S.cfg.dock.apps || []).filter(p => S.apps.some(a => a.path === p));

  api.on('state', s => {
    S = s;
    if (queue.size || sending) return;
    if (document.activeElement?.matches('input[type=range]:active,input[type=color]')) return fill();
    draw();
  });
  api.on('toast', toast);
  api.on('pane', p => {
    const at = p.indexOf(':');
    pane = at < 0 ? p : p.slice(0, at);
    target = at < 0 ? '' : p.slice(at + 1);
    glyphFind = '';
    if (S) { draw(false); $('.lit')?.scrollIntoView({ block: 'center' }); }
  });
  Promise.all([api.state(), api.glyphs()]).then(([s, g]) => { S = s; G = g; draw(false); $('.lit')?.scrollIntoView({ block: 'center' }); });
}
