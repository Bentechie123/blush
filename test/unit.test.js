'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const { execFileSync } = require('child_process');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'blush-'));
const APPS = path.join(tmp, 'Applications');
execFileSync('python3', [path.join(__dirname, 'fixtures.py'), APPS]);
process.env.BLUSH_APPS = APPS;
const C = require('../src/lib/config'), A = require('../src/lib/apps'), W = require('../src/lib/weather'), mac = require('../src/lib/mac');
const { parsePlist } = require('../src/lib/plist'), G = require('../src/glyphs.json');
test.after(() => fs.rmSync(tmp, { recursive: true }));

test('every symbol the app names really exists', () => {
  for (const [id, g] of Object.entries(A.GLYPHS)) assert.ok(G[g], `${id} -> ${g}`);
  for (const [, , icon] of W.CODES) assert.ok(G[icon], icon);
  for (const icon of ['moon', 'cloud-moon', 'sun', 'check-fat', 'battery-charging', 'battery-high', 'hard-drive']) assert.ok(G[icon], icon);
  const ui = fs.readFileSync(path.join(__dirname, '../src/ui/settings.js'), 'utf8');
  const names = [...ui.slice(0, ui.indexOf('PRESETS')).matchAll(/\['[^']+'(?:, '[^']+')?, '([a-z-]+)'\]/g)].map(m => m[1]);
  assert.ok(names.length >= 17);
  for (const n of names) assert.ok(G[n], n);
});
test('reads binary and XML plists', () => {
  for (const n of ['Safari', 'Messages']) {
    const p = parsePlist(fs.readFileSync(path.join(APPS, n + '.app/Contents/Info.plist')));
    assert.equal(p.CFBundleIconFile, 'AppIcon');
    assert.equal(p.Nested.list[4], 'é');
    assert.equal(p.Nested.list[1], true);
    assert.equal(p.Big[299], 299);
  }
  assert.equal(parsePlist(Buffer.from('<plist><dict><key>a</key><string>x &amp; &#x41;</string><key>b</key><string/><key>c</key><array/></dict></plist>')).a, 'x & A');
});
test('finds apps, skips broken ones, sorts them, builds a dock', async () => {
  const l = await A.scan();
  assert.equal(l.length, 50);
  assert.ok(!l.some(a => /Broken|Empty/.test(a.name)));
  assert.deepEqual(l.map(a => a.name).slice(0, 3), ['Activity Monitor', 'App Store', 'Audio MIDI Setup']);
  assert.equal(l.find(a => a.name === 'Blob').cat, 'Entertainment');
  assert.equal(l.find(a => a.name === 'Terminal').cat, 'Utilities');
  assert.equal(A.starterDock(l).length, 15);
  assert.equal((await A.readIcon(l.find(a => a.name === 'Star Pal'))).readUInt32BE(0), 0x89504e47);
  assert.deepEqual(A.runningFrom(`/sbin/launchd\n${APPS}/Mail.app/Contents/MacOS/Mail\n`, l), [APPS + '/Mail.app']);
});
test('settings survive junk, bad files and saving', () => {
  for (const junk of [null, 5, 'x', [], { look: 7, dock: [], widgets: [null, { kind: 'nope' }], apps: [], looks: {} }]) assert.ok(C.normalize(junk).look.tint);
  const c = C.normalize({ look: { tint: 'red;}', radius: 9999, gradient: NaN, iconStyle: 'zzz' }, widgets: [{ kind: 'clock', id: 'a', x: 'q' }, { kind: 'note', id: 'a' }] });
  assert.equal(c.look.tint, C.LOOK.tint);
  assert.equal(c.look.radius, 50);
  assert.equal(c.look.iconStyle, 'tinted');
  assert.notEqual(c.widgets[0].id, c.widgets[1].id);
  const f = path.join(tmp, 'x/config.json');
  C.save(f, c);
  assert.deepEqual(C.load(f), c);
  assert.deepEqual(C.normalize(c), c);
  fs.writeFileSync(f, '{"look":');
  assert.equal(C.load(f).look.tint, C.LOOK.tint);
  assert.ok(fs.existsSync(f + '.broken'));
});
test('it starts with the Mac unless switched off', () => {
  assert.equal(C.normalize({}).login, true);
  assert.equal(C.normalize({ login: false }).login, false);
});
test('setPath changes one thing and refuses nasty keys', () => {
  const c = C.normalize({});
  assert.equal(C.setPath(c, ['look', 'tint'], '#00ff00').look.tint, '#00ff00');
  assert.equal(c.look.tint, C.LOOK.tint);
  assert.equal(C.setPath(c, ['look', '__proto__', 'x'], 1), c);
  const d = C.setPath(c, ['apps', '/A.app', 'name'], 'Hi');
  assert.equal(d.apps['/A.app'].name, 'Hi');
  assert.deepEqual(C.setPath(d, ['apps', '/A.app', 'name'], undefined).apps, {});
});
test('the Apple Dock always goes back exactly how it was', () => {
  for (const start of [{}, { autohide: '1', 'autohide-delay': '0.5' }, { autohide: '0' }]) {
    const d = { ...start }, dir = fs.mkdtempSync(path.join(tmp, 'd'));
    const run = (cmd, [op, , key, , v]) => {
      if (cmd !== 'defaults') return '';
      if (op === 'read') { if (!(key in d)) throw new Error('missing'); return d[key] + '\n'; }
      if (op === 'delete') delete d[key]; else d[key] = v === 'true' ? '1' : v === 'false' ? '0' : v;
      return '';
    };
    const m = mac(dir, run);
    m.hideDock();
    assert.equal(d['autohide-delay'], '1000');
    mac(dir, run).hideDock(); // relaunch after a crash must not overwrite the backup
    m.restoreDock();
    assert.deepEqual(d, start);
    assert.equal(m.isHidden(), false);
    m.restoreDock();
  }
});
test('weather answers are read correctly', () => {
  const d = { current: { temperature_2m: 19.6, weather_code: 0, is_day: 0 }, daily: { time: ['2026-12-26', '2026-12-27'], weather_code: [3, 71], temperature_2m_max: [33.2, 30], temperature_2m_min: [1.6, -4.4] } };
  const f = W.shape(d);
  assert.deepEqual([f.temp, f.text, f.icon, f.high, f.low, f.days[1].icon, f.days[1].low], [20, 'Clear', 'moon', 33, 2, 'cloud-snow', -4]);
  assert.throws(() => W.shape({ current: {}, daily: {} }));
});
