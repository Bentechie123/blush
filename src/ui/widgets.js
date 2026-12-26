'use strict';
{
  const desk = $('#desk');
  let S, G = null, battery = null, drag = null;
  const nodes = new Map();   // id -> element
  const drawn = new Map();   // id -> what it was drawn from, to skip needless redraws
  const forecasts = new Map();
  const glyph = (name, cls) => svg(G[name] || '').replace('<svg', `<svg class="${cls}"`);
  const find = id => S.cfg.widgets.find(w => w.id === id);
  const save = async (id, patch) => { S = await api.set(['widgets'], S.cfg.widgets.map(w => (w.id === id ? { ...w, ...patch } : w))); draw(); };

  const firstDay = (() => { try { const l = new Intl.Locale(navigator.language); return ((l.getWeekInfo?.() ?? l.weekInfo).firstDay) % 7; } catch { return 0; } })();
  function month(now) {
    const y = now.getFullYear(), m = now.getMonth();
    const lead = (new Date(y, m, 1).getDay() - firstDay + 7) % 7, count = new Date(y, m + 1, 0).getDate();
    const names = Array.from({ length: 7 }, (_, i) => new Date(2023, 0, 1 + firstDay + i).toLocaleDateString(undefined, { weekday: 'narrow' }));
    return `<div class="days">${names.map(n => `<span class="h">${esc(n)}</span>`).join('')}${'<i></i>'.repeat(lead)}${
      Array.from({ length: count }, (_, i) => (i + 1 === now.getDate() ? `<b class="now">${i + 1}</b>` : `<span>${i + 1}</span>`)).join('')}</div>`;
  }
  const wide = now => now.toLocaleDateString(undefined, { month: 'long' });

  function dial(now) {
    const m = now.getMinutes(), h = now.getHours() % 12 + m / 60;
    const ticks = Array.from({ length: 60 }, (_, i) => `<line x1="100" y1="${i % 5 ? 9 : 7}" x2="100" y2="${i % 5 ? 13 : 19}" transform="rotate(${i * 6} 100 100)" stroke-width="${i % 5 ? 1.2 : 3}" opacity="${i % 5 ? .55 : 1}"/>`).join('');
    const hand = (deg, len, w) => `<line x1="100" y1="112" x2="100" y2="${100 - len}" stroke-width="${w}" transform="rotate(${deg} 100 100)"/>`;
    return `<svg class="dial" viewBox="0 0 200 200" role="img" aria-label="${esc(now.toLocaleTimeString([], { timeStyle: 'short' }))}"><g stroke="currentColor" stroke-linecap="round">${ticks}${hand(h * 30, 46, 7)}${hand(m * 6, 72, 4.5)}</g><circle cx="100" cy="100" r="6"/></svg>`;
  }
  const dayNum = d => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5;
  const local = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const gb = n => (n >= 1e12 ? (n / 1e12).toFixed(1) + ' TB' : Math.round(n / 1e9) + ' GB');
  const tasks = t => t.split('\n').filter(l => l.trim()).map(l => ({ done: l.startsWith('[x] '), text: l.replace(/^\[[x ]\] /, '') }));
  const pack = list => list.map(t => (t.done ? '[x] ' : '[ ] ') + t.text).join('\n');
  const edit = (text, label) => `<p class="sm" style="margin:0">${text}</p><button class="link" data-edit>${label}</button>`;

  let disk = null;
  const VIEW = {
    calendar(w, now) {
      if (w.size === 'm') return `<div class="in"><div class="calrow"><div><span class="sm">${esc(now.toLocaleDateString(undefined, { weekday: 'long' }))}</span><span class="big">${now.getDate()}</span><span class="sm end">${esc(wide(now))}</span></div><div>${month(now)}</div></div></div>`;
      return `<div class="in"><span class="sm" style="font-weight:700">${esc(wide(now))}</span>${month(now)}</div>`;
    },
    weather(w) {
      if (w.lat === null) return `<div class="in mid">${edit('Weather', 'Choose a city')}</div>`;
      const f = forecasts.get(w.id)?.data;
      if (!f) return `<div class="in"><span class="sm">${esc(w.text)}</span><span class="big">--°</span><span class="sm end">${forecasts.has(w.id) ? 'No connection. Trying again soon.' : 'Loading…'}</span></div>`;
      const hl = `H:${f.high}° L:${f.low}°`;
      if (w.size === 's') return `<div class="in"><span class="sm">${esc(w.text)}</span><span class="big">${f.temp}°</span>${glyph(f.icon, 'sky')}<span class="sm">${esc(f.text)}</span><span class="sm">${hl}</span></div>`;
      const days = f.days.map((d, i) => { const n = i ? esc(local(d.date).toLocaleDateString(undefined, { weekday: 'short' })) : 'Today';
        return w.size === 'l' ? `<div><span>${n}</span>${glyph(d.icon, '')}<span>${d.high}°</span><span style="opacity:.7">${d.low}°</span></div>` : `<div>${n}${glyph(d.icon, '')}${d.high}°</div>`; }).join('');
      return `<div class="in"><div class="head"><div><div class="sm">${esc(w.text)}</div><div class="${w.size === 'l' ? 'big' : ''}" style="${w.size === 'l' ? '' : 'font-size:3.4em;font-weight:300;line-height:1.1'}">${f.temp}°</div></div><div class="sm" style="text-align:right">${esc(f.text)}<br>${hl}</div></div><div class="five">${days}</div></div>`;
    },
    clock(w, now) {
      if (w.face !== 'digital') return `<div class="in mid" style="inset:.7em">${dial(now)}</div>`;
      const parts = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).formatToParts(now).filter(p => p.type !== 'dayPeriod').map(p => p.value).join('').trim();
      return `<div class="in mid"><span class="digits">${esc(parts)}</span><span class="sm" style="margin-top:.5em">${esc(now.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }))}</span></div>`;
    },
    battery() {
      const pct = battery ? Math.round(battery.level * 100) : null;
      return `<div class="in">${glyph(battery?.charging ? 'battery-charging' : 'battery-high', 'ico')}<span class="big end">${pct === null ? '--' : pct + '%'}</span><span class="sm">${battery?.charging ? (pct === 100 ? 'Charged' : 'Charging') : 'Battery'}</span><div class="bar"><i style="width:${pct || 0}%"></i></div></div>`;
    },
    storage() {
      const used = disk ? Math.round((1 - disk.free / disk.total) * 100) : 0;
      return `<div class="in">${glyph('hard-drive', 'ico')}<span class="end" style="font-size:2.9em;font-weight:300">${disk ? gb(disk.free) : '--'}</span><span class="sm">free${disk ? ` of ${gb(disk.total)}` : ''}</span><div class="bar"><i style="width:${used}%"></i></div></div>`;
    },
    countdown(w, now) {
      if (!w.date) return `<div class="in mid">${edit('Countdown', 'Pick a date')}</div>`;
      const n = dayNum(local(w.date)) - dayNum(now), a = Math.abs(n);
      return `<div class="in"><span class="sm" style="font-weight:700">${esc(w.title || 'Countdown')}</span><span class="big end">${n ? a : 'Today!'}</span><span class="sm">${n ? `${a === 1 ? 'day' : 'days'} ${n > 0 ? 'to go' : 'ago'}` : 'It’s here'}</span></div>`;
    },
    greeting(w, now) {
      const h = now.getHours(), part = h < 5 ? 'Good night' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
      return `<div class="in">${glyph(h >= 6 && h < 18 ? 'sun' : 'moon', 'ico')}<span class="hello end">${part}${w.title ? ', ' + esc(w.title) : ''}</span><span class="sm" style="margin-top:.4em">${esc(w.text || now.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' }))}</span></div>`;
    },
    photo: w => (w.photo ? '<img class="photo" alt="" draggable="false">' : `<div class="in mid">${edit('Photo', 'Choose a photo')}</div>`),
    note: () => '<div class="in"><textarea maxlength="5000" placeholder="Write something…" aria-label="Note"></textarea></div>',
    todo: w => `<div class="in"><span class="sm" style="font-weight:700">${esc(w.title || 'To do')}</span><div class="list">${tasks(w.text).map((t, i) => `<div class="task ${t.done ? 'done' : ''}"><button data-task="${i}" aria-label="${t.done ? 'Remove' : 'Finish'} ${esc(t.text)}">${t.done ? svg(G['check-fat']) : ''}</button><span>${esc(t.text)}</span></div>`).join('')}</div><div class="list add"><input maxlength="200" placeholder="Add a task" aria-label="Add a task"></div></div>`,
  };
  // The part of the time each widget actually shows, so it redraws only when that changes.
  const TICK = { calendar: n => n.toDateString(), countdown: n => n.toDateString(), clock: n => n.toDateString() + n.getHours() + ':' + n.getMinutes(), greeting: n => n.toDateString() + n.getHours(),
    battery: () => battery && battery.level + '/' + battery.charging, storage: () => disk && gb(disk.free) };

  function place(el, w) {
    const x = Math.max(0, Math.min(w.x, innerWidth - el.offsetWidth)), y = Math.max(0, Math.min(w.y, innerHeight - el.offsetHeight));
    el.style.left = x + 'px';
    el.style.top = y + 'px';
  }
  function draw() {
    if (!S || !G) return;
    const { cfg } = S, now = new Date();
    applyLook(cfg.look);
    document.documentElement.style.setProperty('--w-on', cfg.look.widgetColor);
    for (const [id, el] of nodes) if (!find(id)) { el.remove(); nodes.delete(id); drawn.delete(id); forecasts.delete(id); }
    for (const w of cfg.widgets) {
      let el = nodes.get(w.id);
      if (!el) { el = document.createElement('section'); el.dataset.id = w.id; nodes.set(w.id, el); desk.append(el); }
      el.className = `w ${w.size}${drag?.el === el ? ' held' : ''}`;
      const c = w.color || cfg.look.widgetColor;
      el.style.setProperty('--w-bg', fade(c, cfg.look.widgetOpacity));
      el.style.setProperty('--w-on', c);
      if (drag?.el !== el) place(el, w);
      if (w.kind === 'weather') fetchWeather(w);
      const { x, y, color, ...look } = w;
      if (w.kind === 'note') delete look.text;
      const key = JSON.stringify([look, w.kind === 'weather' ? forecasts.get(w.id) : TICK[w.kind]?.(now)]);
      if (drawn.get(w.id) !== key) {
        const typing = el.contains(document.activeElement) && document.activeElement.tagName === 'INPUT' ? document.activeElement.value : null;
        el.innerHTML = VIEW[w.kind](w, now);
        drawn.set(w.id, key);
        if (typing !== null) { const i = $('input', el); if (i) { i.value = typing; i.focus(); } }
        if (w.photo && w.kind === 'photo') api.photoData(w.photo).then(u => { const i = $('.photo', el); if (u && i) i.src = u; else if (i) el.innerHTML = VIEW.photo({ photo: '' }); });
      }
      if (w.kind === 'note') { const t = $('textarea', el); if (document.activeElement !== t && t.value !== w.text) t.value = w.text; }
    }
  }
  function fetchWeather(w) {
    if (w.lat === null) return;
    const key = [w.lat, w.lon, S.cfg.units].join(), old = forecasts.get(w.id);
    if (old && old.key === key && Date.now() - old.at < (old.data ? 15 : 1) * 60e3) return;
    const mark = { key, at: Date.now(), data: old?.key === key ? old.data : undefined };
    if (old?.key !== key) forecasts.delete(w.id);
    if (busy.has(w.id + key)) return;
    busy.add(w.id + key);
    api.weather(w.lat, w.lon).catch(() => null).then(d => {
      busy.delete(w.id + key);
      const cur = find(w.id);
      if (!cur || [cur.lat, cur.lon, S.cfg.units].join() !== key) return draw();
      forecasts.set(w.id, { ...mark, data: d || mark.data });
      draw();
    });
  }
  const busy = new Set();

  // ---- the window lets clicks through to the desktop unless the pointer is on a widget ----
  let over = false;
  const hit = on => { if (on !== over) { over = on; api.hit(on); } };
  addEventListener('mousemove', e => { if (!drag) hit(!!e.target.closest?.('.w')); });
  document.documentElement.addEventListener('mouseleave', () => { if (!drag) hit(false); });

  desk.addEventListener('pointerdown', e => {
    const el = e.target.closest('.w');
    if (!el || e.button || S.cfg.lockWidgets || e.target.closest('textarea,input,button')) return;
    document.activeElement?.blur();
    drag = { el, dx: e.clientX - el.offsetLeft, dy: e.clientY - el.offsetTop, sx: e.clientX, sy: e.clientY, moved: false };
    el.setPointerCapture(e.pointerId);
  });
  desk.addEventListener('pointermove', e => {
    if (!drag) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 4) return;
    drag.moved = true;
    drag.el.classList.add('held');
    place(drag.el, { x: e.clientX - drag.dx, y: e.clientY - drag.dy });
  });
  const drop = () => {
    if (!drag) return;
    const { el, moved } = drag;
    drag = null;
    el.classList.remove('held');
    if (moved) save(el.dataset.id, snap(el));
  };
  desk.addEventListener('pointerup', drop);
  desk.addEventListener('pointercancel', drop);
  // Lines up with neighbours and screen edges when close.
  function snap(el) {
    const GAP = 16, near = 12, w = el.offsetWidth, h = el.offsetHeight;
    const xs = [20, innerWidth - w - 20], ys = [20, innerHeight - h - 20];
    for (const o of nodes.values()) {
      if (o === el) continue;
      const l = o.offsetLeft, t = o.offsetTop, r = l + o.offsetWidth, b = t + o.offsetHeight;
      xs.push(l, r + GAP, l - GAP - w, r - w);
      ys.push(t, b + GAP, t - GAP - h, b - h);
    }
    const to = (v, list) => { const c = list.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a)); return Math.abs(c - v) <= near ? c : v; };
    return { x: to(el.offsetLeft, xs), y: to(el.offsetTop, ys) };
  }

  desk.addEventListener('contextmenu', e => { const id = e.target.closest('.w')?.dataset.id; if (id) api.menu('widget', id); });
  desk.addEventListener('dblclick', e => { const el = e.target.closest('.w'); if (el && !e.target.closest('textarea,input,button')) api.settings('widgets:' + el.dataset.id); });
  desk.addEventListener('click', e => {
    const id = e.target.closest('.w')?.dataset.id;
    if (e.target.closest('[data-edit]')) return api.settings('widgets:' + id);
    const t = e.target.closest('[data-task]');
    if (!t) return;
    const list = tasks(find(id).text), i = +t.dataset.task;
    if (list[i].done) list.splice(i, 1); else list[i].done = true;
    save(id, { text: pack(list) });
  });
  desk.addEventListener('keydown', e => {
    if (e.key === 'Escape') e.target.blur();
    if (e.key !== 'Enter' || e.isComposing || e.target.tagName !== 'INPUT') return;
    const text = e.target.value.trim(), id = e.target.closest('.w').dataset.id;
    if (!text) return;
    e.target.value = '';
    save(id, { text: pack([...tasks(find(id).text), { done: false, text }]) });
  });
  let typing;
  const saveNote = t => save(t.closest('.w').dataset.id, { text: t.value });
  desk.addEventListener('input', e => { if (e.target.tagName === 'TEXTAREA') { clearTimeout(typing); const t = e.target; typing = setTimeout(() => t.isConnected && saveNote(t), 400); } });
  desk.addEventListener('focusout', e => { if (e.target.tagName === 'TEXTAREA' && e.target.isConnected && find(e.target.closest('.w').dataset.id)) { clearTimeout(typing); saveNote(e.target); } });

  api.on('state', s => { S = s; draw(); });
  addEventListener('resize', draw);
  addEventListener('online', () => { for (const f of forecasts.values()) f.at = 0; draw(); });
  setInterval(draw, 5000);
  const readDisk = () => api.storage().then(d => { disk = d; draw(); });
  setInterval(readDisk, 10 * 60e3);
  readDisk();
  navigator.getBattery?.().then(b => { battery = b; for (const ev of ['levelchange', 'chargingchange']) b.addEventListener(ev, draw); draw(); }).catch(() => {});
  Promise.all([api.state(), api.glyphs()]).then(([s, g]) => { S = s; G = g; draw(); });
}
