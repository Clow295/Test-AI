'use strict';

const { deflateSync } = require('node:zlib');
const fs = require('node:fs');

const crcTable = Array.from({ length: 256 }, (_, value) => {
  for (let bit = 0; bit < 8; bit++) value = (value >>> 1) ^ (value & 1 ? 0xedb88320 : 0);
  return value;
});

function chunk(name, data) {
  const kind = Buffer.from(name, 'ascii');
  let crc = 0xffffffff;
  for (const bytes of [kind, data]) for (const byte of bytes) crc = (crc >>> 8) ^ crcTable[(crc ^ byte) & 255];
  const result = Buffer.alloc(data.length + 12);
  result.writeUInt32BE(data.length);
  kind.copy(result, 4);
  data.copy(result, 8);
  result.writeUInt32BE((crc ^ 0xffffffff) >>> 0, result.length - 4);
  return result;
}

function writePng(file, width, height, rgbAt) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 2;
  const stride = width * 3 + 1;
  const pixels = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const rgb = rgbAt(x, y);
    for (let c = 0; c < 3; c++) pixels[y * stride + 1 + x * 3 + c] = rgb[c];
  }
  fs.writeFileSync(file, Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', header), chunk('IDAT', deflateSync(pixels)), chunk('IEND', Buffer.alloc(0)),
  ]));
}

function triptych(file, pic, changed) {
  const w = pic.W * 8;
  const h = pic.H * 8;
  const gap = 8;
  const colors = Array.from(pic.palette, (hex) => hex.match(/[a-f\d]{2}/gi).map((x) => parseInt(x, 16)));
  writePng(file, 3 * w + 2 * gap, h, (x, y) => {
    const panel = Math.floor(x / (w + gap));
    const col = x % (w + gap);
    if (col >= w) return [238, 238, 238];
    const i = (pic.H - 1 - Math.floor(y / 8)) * pic.W + Math.floor(col / 8);
    if (panel === 2) return pic.colors[i] !== changed[i] ? [255, 196, 0] : [37, 40, 47];
    return colors[panel === 0 ? pic.colors[i] : changed[i]] || [238, 238, 238];
  });
}
module.exports = { triptych };
