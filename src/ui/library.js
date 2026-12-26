'use strict';
{
  const TABS = ['All', 'Social', 'Entertainment', 'Creativity', 'Productivity & Finance', 'Information & Reading', 'Utilities', 'Other'];
  const STARTERS = ['systempreferences', 'AppStore', 'Notes', 'Photos', 'Safari', 'Music', 'MobileSMS', 'FaceTime', 'mail', 'iCal'].map(i => 'com.apple.' + i);
  const q = $('#q'), box = $('#scroll'), tabs = $('#tabs');
  let S, tab = 'All', sel = 0, shown = [];

  const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  function search(list, text) {
    const t = plain(text.trim());
    const rank = a => {
      const n = plain(a.name), r = plain(a.realName);
      if (n.startsWith(t) || r.startsWith(t)) return 0;
      if (n.split(/\s+/).some(w => w.startsWith(t))) return 1;
      return n.includes(t) || r.includes(t) ? 2 : 9;
    };
    return list.map(a => [rank(a), a]).filter(([r]) => r < 9).sort((a, b) => a[0] - b[0]).map(([, a]) => a);
  }

  function draw(keep) {
    const { cfg } = S, apps = S.apps.filter(a => !a.hidden), L = cfg.library;
    applyLook(cfg.look);
    document.documentElement.style.setProperty('--cols', L.columns);
    document.documentElement.style.setProperty('--size', L.iconSize + 'px');
    const cats = TABS.filter(t => t === 'All' || apps.some(a => a.cat === t));
    if (!cats.includes(tab)) tab = 'All';
    tabs.innerHTML = cats.map(t => `<button role="tab" aria-selected="${t === tab}" data-tab="${esc(t)}">${esc(t)}</button>`).join('');

    let groups;
    if (q.value.trim()) groups = [['', search(apps, q.value)]];
    else if (tab !== 'All') groups = [['', apps.filter(a => a.cat === tab)]];
    else {
      const often = apps.filter(a => cfg.launches[a.path]).sort((a, b) => cfg.launches[b.path] - cfg.launches[a.path]);
      const starters = STARTERS.map(id => apps.find(a => a.id === id)).filter(a => a && !often.includes(a));
      const main = apps.filter(a => !/\/Utilities\//.test(a.path)), util = apps.filter(a => /\/Utilities\//.test(a.path));
      groups = [['', L.suggestions ? [...often, ...starters].slice(0, L.columns) : []], ['Applications', main], ['Other', util]];
    }
    groups = groups.filter(g => g[1].length);
    shown = groups.flatMap(g => g[1]);
    const top = box.scrollTop;
    box.replaceChildren();
    if (!shown.length) box.innerHTML = `<p class="none">${q.value.trim() ? `No apps called “${esc(q.value.trim())}”.` : 'Looking for your apps…'}</p>`;
    groups.forEach(([title, list], i) => {
      if (title && i) box.insertAdjacentHTML('beforeend', `<h2>${esc(title)}</h2>`);
      const grid = document.createElement('div');
      grid.className = 'grid';
      for (const a of list) {
        const b = document.createElement('button');
        b.className = 'app';
        b.tabIndex = -1;
        b.dataset.path = a.path;
        b.title = a.name;
        const name = document.createElement('em');
        name.textContent = a.name;
        b.append(tile(a, cfg.look), name);
        grid.append(b);
      }
      box.append(grid);
    });
    if (!keep) sel = 0;
    pick(Math.min(sel, shown.length - 1), false);
    box.scrollTop = keep ? top : 0;
  }
  function pick(i, scroll = true) {
    const cells = $$('.app', box);
    if (!cells.length) return;
    sel = Math.max(0, Math.min(cells.length - 1, i));
    cells.forEach((c, n) => c.classList.toggle('on', n === sel));
    if (scroll) cells[sel].scrollIntoView({ block: 'nearest' });
  }
  // Up and down go by what's on screen, since rows can be part-full.
  function vertical(dir) {
    const cells = $$('.app', box), now = cells[sel]?.getBoundingClientRect();
    if (!now) return;
    let best = -1, score = Infinity;
    cells.forEach((c, i) => {
      const r = c.getBoundingClientRect(), dy = (r.top - now.top) * dir;
      if (dy > 5 && dy * 10 + Math.abs(r.left - now.left) < score) { score = dy * 10 + Math.abs(r.left - now.left); best = i; }
    });
    if (best >= 0) pick(best);
  }

  q.addEventListener('input', () => draw());
  tabs.addEventListener('click', e => { const t = e.target.closest('button')?.dataset.tab; if (t) { tab = t; q.value = ''; draw(); q.focus(); } });
  box.addEventListener('click', e => { const p = e.target.closest('.app')?.dataset.path; if (p) api.launch(p); });
  box.addEventListener('contextmenu', e => { const p = e.target.closest('.app')?.dataset.path; if (p) api.menu('app', p); });
  $('#gear').addEventListener('click', () => { api.hideLibrary(); api.settings('library'); });
  addEventListener('keydown', e => {
    if (e.isComposing || !S) return;
    const go = { ArrowDown: () => vertical(1), ArrowUp: () => vertical(-1), ArrowRight: () => pick(sel + 1), ArrowLeft: () => pick(sel - 1),
      Enter: () => { if (shown[sel]) api.launch(shown[sel].path); }, Escape: () => { if (q.value) { q.value = ''; draw(); } else api.hideLibrary(); } }[e.key];
    if (go) { e.preventDefault(); go(); }
  });
  api.on('open', () => { q.value = ''; tab = 'All'; if (S) draw(); q.focus(); });
  api.on('state', s => { S = s; draw(true); });
  api.state().then(s => { S = s; draw(); q.focus(); });
}
