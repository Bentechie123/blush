'use strict';
// An .icns file is a list of images. Modern ones are plain PNGs we can lift straight out.

const PREFER = ['ic13', 'ic08', 'ic09', 'ic07', 'ic14', 'ic12', 'ic10', 'ic11'];
const isPng = b => b.length > 8 && b.readUInt32BE(0) === 0x89504e47;

exports.pngFromIcns = buf => {
  if (buf.length < 8 || buf.toString('latin1', 0, 4) !== 'icns') return null;
  const found = {};
  for (let p = 8; p + 8 <= buf.length;) {
    const type = buf.toString('latin1', p, p + 4), size = buf.readUInt32BE(p + 4);
    if (size < 8 || p + size > buf.length) break;
    const data = buf.subarray(p + 8, p + size);
    if (isPng(data)) found[type] = data;
    p += size;
  }
  const best = PREFER.find(t => found[t]);
  return best ? found[best] : null;
};

exports.icnsFromPngs = pngs => {
  const parts = Object.entries(pngs).map(([type, png]) => {
    const head = Buffer.alloc(8);
    head.write(type, 0, 'latin1');
    head.writeUInt32BE(png.length + 8, 4);
    return Buffer.concat([head, png]);
  });
  const body = Buffer.concat(parts), head = Buffer.alloc(8);
  head.write('icns', 0, 'latin1');
  head.writeUInt32BE(body.length + 8, 4);
  return Buffer.concat([head, body]);
};
