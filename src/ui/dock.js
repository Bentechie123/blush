'use strict';
{
  const GRID = '<path d="M112,48V96a16,16,0,0,1-16,16H48A16,16,0,0,1,32,96V48A16,16,0,0,1,48,32H96A16,16,0,0,1,112,48Zm96-16H160a16,16,0,0,0-16,16V96a16,16,0,0,0,16,16h48a16,16,0,0,0,16-16V48A16,16,0,0,0,208,32ZM96,144H48a16,16,0,0,0-16,16v48a16,16,0,0,0,16,16H96a16,16,0,0,0,16-16V160A16,16,0,0,0,96,144Zm112,0H160a16,16,0,0,0-16,16v48a16,16,0,0,0,16,16h48a16,16,0,0,0,16-16V160A16,16,0,0,0,208,144Z"/>';
  const TRASH = '<path d="M216,48H176V40a24,24,0,0,0-24-24H104A24,24,0,0,0,80,40v8H40a8,8,0,0,0,0,16h8V208a16,16,0,0,0,16,16H192a16,16,0,0,0,16-16V64h8a8,8,0,0,0,0-16ZM112,168a8,8,0,0,1-16,0V104a8,8,0,0,1,16,0Zm48,0a8,8,0,0,1-16,0V104a8,8,0,0,1,16,0Zm0-120H96V40a8,8,0,0,1,8-8h48a8,8,0,0,1,8,8Z"/>';
  const dock = $('#dock');
  let S, base = 48, items = [], drag = null, day = '';

  function draw() {
    const { cfg, apps, running } = S, d = cfg.dock;
    day = new Date().toDateString();
    applyLook(cfg.look);
    document.body.className = d.position;
    const list = (d.apps || []).map(p => apps.find(a => a.path === p)).filter(Boolean);
    const n = list.length + 1 + (d.trash ? 1 : 0);
    const room = (d.position === 'bottom' ? innerWidth : innerHeight) - 60;
    base = Math.max(16, Math.min(d.size, Math.floor(room / n - d.gap - 2)));
    document.documentElement.style.setProperty('--base', base + 'px');
    document.documentElement.style.setProperty('--gap', d.gap + 'px');
    const make = (kind, app) => {
      const b = document.createElement('button');
      b.className = 'item';
      b.dataset.kind = kind;
      b.setAttribute('aria-label', app.name);
      if (kind === 'app') { b.dataset.path = app.path; b.draggable = true; }
      b.append(tile(app, cfg.look.iconStyle === 'original' && kind !== 'app' ? { ...cfg.look, iconStyle: 'tinted' } : cfg.look));
      if (d.labels) b.insertAdjacentHTML('beforeend', `<span class="tip">${esc(app.name)}</span>`);
      if (d.dots && running.includes(app.path)) b.insertAdjacentHTML('beforeend', '<span class="dot"></span>');
      return b;
    };
    dock.replaceChildren(make('library', { name: 'App Library', svg: GRID }), ...list.map(a => make('app', a)));
    if (d.trash) dock.append(document.createElement('hr'), make('trash', { name: 'Trash', svg: TRASH }));
    items = $$('.item', dock);
    size(null);
  }

  // Icons swell near the pointer. Distances use the resting layout so nothing jitters.
  function size(pos) {
    const d = S.cfg.dock, peak = d.magnify / 100, step = base + d.gap, reach = step * 2.6;
    const mid = (d.position === 'bottom' ? innerWidth : innerHeight) / 2;
    items.forEach((el, i) => {
      const c = mid + (i - (items.length - 1) / 2) * step;
      const far = pos === null ? reach : Math.min(reach, Math.abs(pos - c));
      const k = 1 + (peak - 1) * (Math.cos(far / reach * Math.PI) + 1) / 2;
      el.firstChild.style.setProperty('--s', base * k + 'px');
    });
  }

  let over = false;
  const hit = on => { if (on !== over) { over = on; api.hit(on); } };
  addEventListener('mousemove', e => {
    if (!S) return;
    const inside = !!e.target.closest?.('#dock');
    hit(inside);
    size(inside && !drag ? (S.cfg.dock.position === 'bottom' ? e.clientX : e.clientY) : null);
  });
  document.documentElement.addEventListener('mouseleave', () => { if (S && !drag) { hit(false); size(null); } });

  dock.addEventListener('click', e => {
    const b = e.target.closest('.item');
    if (!b) return;
    if (b.dataset.kind === 'library') return api.library();
    if (b.dataset.kind === 'trash') return api.trash();
    if (!S.running.includes(b.dataset.path)) b.classList.add('bounce');
    api.launch(b.dataset.path);
  });
  dock.addEventListener('animationend', e => e.target.closest('.item')?.classList.remove('bounce'));
  dock.addEventListener('contextmenu', e => {
    const b = e.target.closest('.item');
    if (b?.dataset.path) api.menu('app', b.dataset.path); else api.menu('dock');
  });

  // Drag an icon to move it; let go away from the dock to leave things as they were.
  dock.addEventListener('dragstart', e => {
    drag = e.target.closest('.item');
    if (!drag?.dataset.path) { drag = null; return e.preventDefault(); }
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', '');
    size(null);
    requestAnimationFrame(() => drag?.classList.add('dragging'));
  });
  dock.addEventListener('dragover', e => {
    if (!drag) return;
    e.preventDefault();
    const t = e.target.closest('.item');
    if (!t?.dataset.path || t === drag) return;
    const r = t.getBoundingClientRect();
    const after = S.cfg.dock.position === 'bottom' ? e.clientX > r.left + r.width / 2 : e.clientY > r.top + r.height / 2;
    t[after ? 'after' : 'before'](drag);
  });
  let dropped = false;
  dock.addEventListener('drop', e => { e.preventDefault(); dropped = true; });
  dock.addEventListener('dragend', async () => {
    if (!drag) return;
    drag = null;
    if (dropped) {
      const shown = $$('.item[data-path]', dock).map(b => b.dataset.path);
      const gone = (S.cfg.dock.apps || []).filter(p => !shown.includes(p)); // keep apps that are only missing for now
      S = await api.set(['dock', 'apps'], [...shown, ...gone]);
    }
    dropped = false;
    draw();
  });

  const take = s => { S = s; if (!drag) draw(); };
  api.on('state', take);
  api.state().then(take);
  addEventListener('resize', () => S && !drag && draw());
  setInterval(() => { if (S && !drag && new Date().toDateString() !== day) draw(); }, 30e3);
}
