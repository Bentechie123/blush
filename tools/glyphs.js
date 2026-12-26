'use strict';
// Packs the Phosphor "fill" icons (MIT) into one file: { name: "<path .../>" }.
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), dir = path.join(root, 'node_modules/@phosphor-icons/core/assets/fill');
const out = {};
for (const f of fs.readdirSync(dir).sort()) {
  const inner = /<svg[^>]*>([\s\S]*)<\/svg>/.exec(fs.readFileSync(path.join(dir, f), 'utf8'))[1];
  if (!/^(<(path|rect|circle|polygon|ellipse|polyline|line)\b[^<>]*\/>|<\/?g[^<>]*>|<path[^<>]*><\/path>)+$/.test(inner)) throw new Error('unexpected svg ' + f);
  out[f.replace('-fill.svg', '')] = inner;
}
fs.writeFileSync(path.join(root, 'src/glyphs.json'), JSON.stringify(out));
fs.copyFileSync(path.join(root, 'node_modules/@phosphor-icons/core/LICENSE'), path.join(root, 'src/PHOSPHOR-LICENSE.txt'));
console.log(Object.keys(out).length, 'glyphs');
