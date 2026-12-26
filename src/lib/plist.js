'use strict';
// Reads the top-level keys we need from Info.plist files, both the XML and the binary kind.

function parseBinary(buf) {
  const t = buf.length - 32;
  const offSize = buf[t + 6], refSize = buf[t + 7];
  const count = Number(buf.readBigUInt64BE(t + 8));
  const top = Number(buf.readBigUInt64BE(t + 16));
  const table = Number(buf.readBigUInt64BE(t + 24));
  const uint = (pos, size) => {
    let n = 0;
    for (let i = 0; i < size; i++) n = n * 256 + buf[pos + i];
    return n;
  };
  const read = (index, depth) => {
    if (index >= count || depth > 32) throw new Error('bad plist');
    let p = uint(table + index * offSize, offSize);
    const marker = buf[p++];
    const type = marker >> 4;
    let len = marker & 15;
    if (type === 0) return marker === 9 ? true : marker === 8 ? false : null;
    if (type === 1) return uint(p, 1 << len);
    if (type === 2) return len === 2 ? buf.readFloatBE(p) : buf.readDoubleBE(p);
    if (type === 3) return new Date(Date.UTC(2001, 0, 1) + buf.readDoubleBE(p) * 1000);
    if (type === 8) return uint(p, len + 1);
    if (len === 15) {
      const size = 1 << (buf[p++] & 15);
      len = uint(p, size);
      p += size;
    }
    if (type === 4) return buf.subarray(p, p + len);
    if (type === 5) return buf.toString('latin1', p, p + len);
    if (type === 6) return Buffer.from(buf.subarray(p, p + len * 2)).swap16().toString('utf16le');
    if (type === 10 || type === 12) {
      return Array.from({ length: len }, (_, i) => read(uint(p + i * refSize, refSize), depth + 1));
    }
    if (type === 13) {
      const out = {};
      for (let i = 0; i < len; i++) {
        const key = read(uint(p + i * refSize, refSize), depth + 1);
        out[key] = read(uint(p + (len + i) * refSize, refSize), depth + 1);
      }
      return out;
    }
    throw new Error('bad plist');
  };
  return read(top, 0);
}

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const unescape = s => s.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (m, e) => {
  if (e[0] !== '#') return ENT[e] ?? m;
  return String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : +e.slice(1));
});

function parseXml(text) {
  const tokens = text.replace(/<!--[\s\S]*?-->/g, '').match(/<[^>]+>|[^<]+/g) || [];
  let i = 0;
  while (i < tokens.length && !/^<plist/.test(tokens[i])) i++;
  i++;
  const next = () => {
    while (i < tokens.length && tokens[i][0] !== '<') i++;
    return tokens[i++];
  };
  const body = tag => {
    let s = '';
    while (i < tokens.length && tokens[i] !== `</${tag}>`) s += tokens[i++];
    i++;
    return unescape(s);
  };
  const value = tok => {
    if (!tok) throw new Error('bad plist');
    const [, tag, closed] = /^<(\w+)[^>]*?(\/)?>$/.exec(tok) || [];
    if (tag === 'true') return true;
    if (tag === 'false') return false;
    if (tag === 'dict') {
      const out = {};
      if (closed) return out;
      for (let t = next(); t !== '</dict>'; t = next()) {
        if (t === '<key/>') { out[''] = value(next()); continue; }
        if (t !== '<key>') throw new Error('bad plist');
        const k = body('key');
        out[k] = value(next());
      }
      return out;
    }
    if (tag === 'array') {
      const out = [];
      if (closed) return out;
      for (let t = next(); t !== '</array>'; t = next()) out.push(value(t));
      return out;
    }
    if (!tag) throw new Error('bad plist');
    const s = closed ? '' : body(tag);
    return tag === 'integer' || tag === 'real' ? Number(s) : s;
  };
  return value(next());
}

exports.parsePlist = buf =>
  buf.subarray(0, 6).toString('latin1') === 'bplist' ? parseBinary(buf) : parseXml(buf.toString('utf8'));
