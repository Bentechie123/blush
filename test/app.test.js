'use strict';
// Drives the real app: clicks, types, drags, and checks nothing errors. Screenshots go to $SHOTS.
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path'), http = require('http');
const { execFileSync } = require('child_process');
const { _electron } = require('playwright');
const root = path.join(__dirname, '..'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'blush-app-'));
const SHOTS = process.env.SHOTS || path.join(tmp, 'shots');
fs.mkdirSync(SHOTS, { recursive: true });
execFileSync('python3', [path.join(__dirname, 'fixtures.py'), tmp + '/Applications']);
const days = Array.from({ length: 5 }, (_, i) => new Date(Date.now() + i * 864e5).toISOString().slice(0, 10));
let online = true;
const srv = http.createServer((q, r) => {
  if (!online) return r.destroy();
  r.setHeader('content-type', 'application/json');
  if (q.url.startsWith('/v1/search')) return r.end(JSON.stringify(q.url.includes('Nowhere') ? {} : { results: [{ name: 'Grand Forks', admin1: 'North Dakota', country: 'United States', latitude: 47.9, longitude: -97 }] }));
  const c = q.url.includes('celsius');
  r.end(JSON.stringify({ current: { temperature_2m: c ? -7 : 20, weather_code: 0, is_day: 0 }, daily: { time: days, weather_code: [0, 3, 71, 2, 0], temperature_2m_max: [33, 28, 25, 30, 35], temperature_2m_min: [2, 5, -3, 8, 12] } }));
});
const until = async (what, fn) => { for (let i = 0; i < 60; i++) { if (await fn()) return; await new Promise(r => setTimeout(r, 100)); } throw new Error('timed out: ' + what); };

(async () => {
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const url = 'http://127.0.0.1:' + srv.address().port, errors = [];
  const env = { ...process.env, BLUSH_APPS: tmp + '/Applications', BLUSH_DATA: tmp + '/data', BLUSH_GEO: url, BLUSH_API: url };
  const start = async () => {
    const app = await _electron.launch({ executablePath: require('electron'), args: ['--no-sandbox', root], env });
    app.process().stderr.on('data', d => { if (/Error|failed/.test(d) && !/dbus|gpu|gl|vaapi|ozone/i.test(d)) errors.push('main: ' + d); });
    const seen = p => { p.on('pageerror', e => errors.push(p.url() + ' ' + e.stack)); p.on('console', m => { if (m.type() === 'error') errors.push(p.url() + ' ' + m.text()); }); };
    app.windows().forEach(seen);
    app.on('window', seen);
    return app;
  };
  const page = async (app, n) => { let p; await until(n + ' window', () => (p = app.windows().find(w => w.url().endsWith(n + '.html')))); await p.waitForLoadState(); return p; };
  const cfg = p => p.evaluate(() => api.state().then(s => s.cfg));
  const shot = (p, n) => p.screenshot({ path: path.join(SHOTS, n + '.png'), omitBackground: true });

  let app = await start();
  const [dock, lib, desk, set] = await Promise.all(['dock', 'library', 'widgets', 'settings'].map(n => page(app, n)));
  await until('dock icons', async () => await dock.locator('.item').count() === 17);

  // Look
  await set.locator('.look').first().waitFor();
  await shot(set, 'settings-look');
  await set.getByText('Ocean').click();
  await until('ocean', async () => (await cfg(set)).look.tint === '#0a84ff');
  await until('dock recoloured', () => dock.evaluate(() => document.documentElement.style.getPropertyValue('--tint') === '#0a84ff'));
  for (const s of ['Light', 'Dark', 'Clear', 'Original', 'Tinted']) await set.getByRole('button', { name: s, exact: true }).click();
  await set.getByLabel('Roundness').fill('40');
  await until('slider saved', async () => (await cfg(set)).look.radius === 40);
  await set.getByText('Save this look').click();
  for (let i = 0; i < 5; i++) await set.getByText('Surprise me').click();
  await set.getByLabel('Use My look 1').click();
  await until('saved look back', async () => { const l = (await cfg(set)).look; return l.radius === 40 && l.tint === '#0a84ff'; });
  await set.getByText('Hot pink').click();
  await until('pink', async () => (await cfg(set)).look.tint === '#ff2d92');

  // Widgets: add every kind, set a city, a date, notes and tasks
  await set.locator('#side').getByText('Widgets').click();
  for (const k of ['Clock', 'Battery', 'Photo', 'Countdown', 'To do', 'Greeting', 'Storage', 'Calendar', 'Weather', 'Note']) await set.locator('.kinds').getByText(k, { exact: true }).click();
  await until('13 widgets', async () => await desk.locator('.w').count() === 13);
  const w = async kind => (await cfg(set)).widgets.filter(x => x.kind === kind);
  const city = set.locator('[data-city]').first();
  await city.fill('Nowhere'); await city.press('Enter');
  await set.getByText('No city by that name').waitFor();
  await city.fill('Grand Forks'); await city.press('Enter');
  await set.getByText('Grand Forks, North Dakota').click();
  await desk.getByText('20°').first().waitFor();
  const soon = new Date(Date.now() + 864e5 * 10), p2 = n => String(n).padStart(2, '0');
  await set.locator('input[type=date]').fill(`${soon.getFullYear()}-${p2(soon.getMonth() + 1)}-${p2(soon.getDate())}`);
  await desk.getByText('days to go').waitFor();
  assert.equal(await desk.locator('.w:has-text("days to go") .big').innerText(), '10');
  await set.getByLabel('Your name').fill('<img src=x onerror=boom()>');
  await desk.getByText('<img src=x').waitFor();
  await set.getByLabel('Your name').fill('Bestie');
  await desk.getByText('Bestie').waitFor();
  assert.equal(await set.getByLabel('Your name').inputValue(), 'Bestie');
  await desk.locator('textarea').first().fill('Buy glitter ✨');
  await until('note saved', async () => (await w('note'))[0].text === 'Buy glitter ✨');
  for (const t of ['Feed the cat', 'Homework']) { await desk.getByLabel('Add a task').fill(t); await desk.getByLabel('Add a task').press('Enter'); await desk.getByText(t).waitFor(); }
  await desk.getByLabel('Finish Feed the cat').click();
  await until('task done', async () => (await w('todo'))[0].text === '[x] Feed the cat\n[ ] Homework');
  for (const size of ['Large', 'Medium', 'Small']) {
    const n = await set.getByRole('button', { name: size, exact: true }).count();
    for (let i = 0; i < n; i++) await set.getByRole('button', { name: size, exact: true }).nth(i).click();
    await until(size, async () => (await cfg(set)).widgets.every(x => x.size === size[0].toLowerCase()));
    const spill = await desk.evaluate(() => [...document.querySelectorAll('.in')].filter(e => e.scrollHeight > e.clientHeight + 2 || e.scrollWidth > e.clientWidth + 2).map(e => e.innerText.slice(0, 40)));
    assert.deepEqual(spill, [], size + ' widgets overflow');
  }
  await shot(set, 'settings-widgets');

  // Drag: moves, snaps to the edge, and stays on screen
  const cal = desk.locator('.w').first();
  await desk.bringToFront();
  const drag = async (x, y) => { const b = await cal.boundingBox(); await desk.mouse.move(b.x + 9, b.y + 9); await desk.mouse.down(); await desk.mouse.move(b.x + 60, b.y + 60, { steps: 3 }); await desk.mouse.move(x, y, { steps: 5 }); await desk.mouse.up(); };
  await drag(5000, 5000);
  await until('drag saved', async () => { const c = (await w('calendar'))[0]; return c.x > 200 && c.y > 200; });
  const b = await cal.boundingBox(), v = await desk.evaluate(() => [innerWidth, innerHeight]);
  assert.ok(b.x + b.width <= v[0] && b.y + b.height <= v[1]);
  await drag(33, 27);
  await until('snap', async () => { const c = (await w('calendar'))[0]; return c.x === 20 && c.y === 20; });

  // Library: search, keyboard, tabs
  await lib.locator('.app').first().waitFor({ state: 'attached' });
  assert.equal(await lib.locator('.app').count(), 57);
  await lib.locator('#q').fill('mes');
  assert.equal(await lib.locator('.app').first().getAttribute('title'), 'Messages');
  await lib.locator('#q').fill('zzzz<b>');
  await lib.getByText('No apps called “zzzz<b>”').waitFor({ state: 'attached' });
  await lib.keyboard.press('Escape');
  await lib.keyboard.press('ArrowDown'); await lib.keyboard.press('ArrowRight');
  assert.equal(await lib.locator('.app.on').getAttribute('title'), 'Blob');
  await lib.keyboard.press('ArrowUp');
  await lib.locator('[data-tab=Social]').click();
  assert.deepEqual(await lib.locator('.app').evaluateAll(l => l.map(e => e.title)), ['Contacts', 'FaceTime', 'Mail', 'Messages']);
  await lib.locator('[data-tab=All]').click();

  // Per-app icon
  await set.locator('#side').getByText('Icons', { exact: true }).click();
  await set.locator('.apps button').nth(5).waitFor();
  await shot(set, 'settings-icons');
  await set.locator('#appfind').fill('odd'); await set.locator('#appfind').fill('zed');
  await set.locator('.apps button').click();
  await set.locator('#own-name').fill('Zaddy');
  await set.locator('#own-name').press('Tab');
  await set.locator('#glyphfind').fill('heart');
  await set.getByRole('button', { name: 'heart', exact: true }).click();
  await until('own icon', () => lib.evaluate(() => !!document.querySelector('[title="Zaddy"] svg')));
  await shot(set, 'settings-icon-editor');
  await set.locator('#own-emoji').fill('🦄');
  await until('emoji', () => lib.evaluate(() => document.querySelector('[title="Zaddy"] .emoji')?.textContent === '🦄'));
  await set.getByText('Reset this icon').click();
  await until('reset', async () => !Object.keys((await cfg(set)).apps).length);

  // Dock: magnify, all sides, reorder, remove
  await dock.bringToFront();
  const item = dock.locator('.item').nth(5), at = await item.boundingBox();
  await dock.mouse.move(at.x + 20, at.y + 25);
  assert.ok((await item.boundingBox()).width > at.width * 1.35, 'magnifies');
  await shot(dock, 'dock');
  await set.locator('#side').getByText('Dock', { exact: true }).click();
  for (const p of ['Left', 'Right', 'Bottom']) {
    await set.getByRole('button', { name: p, exact: true }).click();
    await until('dock ' + p, () => dock.evaluate(c => document.body.className === c, p.toLowerCase()));
    await until('dock fits ' + p, () => dock.evaluate(() => { const r = document.querySelector('#dock').getBoundingClientRect(); return r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; }));
  }
  const before = (await cfg(set)).dock.apps;
  await set.locator('[data-move="0,1"]').click();
  await until('moved', async () => (await cfg(set)).dock.apps[1] === before[0]);
  await set.locator('[data-drop="0"]').click();
  await until('removed', async () => (await cfg(set)).dock.apps.length === before.length - 1);
  await set.getByLabel('Show the Blush dock').click();
  await until('dock closed', () => !app.windows().some(x => x.url().endsWith('dock.html')));
  await set.getByLabel('Show the Blush dock').click();
  await page(app, 'dock');

  // Remaining panes, wallpaper file, then the weather going offline
  await set.locator('#side').getByText('Wallpaper').click();
  await shot(set, 'settings-wallpaper');
  await set.getByText('Use this wallpaper').click();
  await until('wallpaper file', () => fs.readdirSync(tmp + '/data').some(f => /^wallpaper-\d+\.png$/.test(f)));
  for (const n of ['App library', 'General']) { await set.locator('#side').getByText(n).click(); await set.locator('h1').waitFor(); }
  assert.equal(await set.getByLabel('Start up with my Mac').isChecked(), true);
  online = false;
  await set.locator('#side').getByText('Widgets').click();
  await set.getByText('°C').click();
  await desk.getByText('No connection').first().waitFor();

  // A demo desktop for the pictures, then quit and make sure it all comes back
  online = true;
  await set.getByText('°F').click();
  await set.evaluate(async d => {
    const s = await api.state(), city = s.cfg.widgets.find(x => x.kind === 'weather' && x.lat);
    const W = (kind, x, y, size = 's', o = {}) => ({ id: kind, kind, x, y, size, ...o });
    await api.set(['widgets'], [W('calendar', 20, 20), W('weather', 194, 20, 's', { text: city.text, lat: city.lat, lon: city.lon }), W('note', 20, 194, 'm', { text: 'Movie night Saturday, bring snacks' }), W('clock', 20, 368),
      W('battery', 194, 368), W('todo', 20, 542, 's', { text: '[x] Feed the cat\n[ ] Homework' }), W('countdown', 194, 542, 's', { title: 'Birthday', date: d })]);
  }, `${soon.getFullYear()}-${p2(soon.getMonth() + 1)}-${p2(soon.getDate())}`);
  await until('demo', async () => await desk.locator('.w').count() === 7);
  await desk.getByText('Clear').waitFor({ timeout: 70000 });
  await shot(desk, 'widgets'); await shot(lib, 'library'); await shot(await page(app, 'dock'), 'dock-rest');
  const last = await cfg(set);
  await app.evaluate(({ app: a }) => setTimeout(() => a.quit(), 50));
  await new Promise(r => app.process().once('exit', r));
  app = await start();
  const again = await page(app, 'widgets');
  assert.deepEqual(await cfg(again), last);
  await new Promise(r => setTimeout(r, 500));
  assert.ok(!app.windows().some(x => x.url().endsWith('settings.html')), 'settings stay shut on later starts');
  await app.close();
  assert.deepEqual(errors, []);
  console.log('app test passed');
})().catch(e => { console.error('FAILED', e); process.exitCode = 1; }).finally(() => { srv.close(); setTimeout(() => process.exit(), 300); });
