// public/ 의 PNG 아이콘(홈 화면용)을 만든다: node scripts/make-icons.mjs
// 외부 라이브러리 없이 zlib 로 직접 PNG 를 쓴다. 그림은 icon.svg 와 같은 얇은 선 격자 + 가운데 앰버 칸.
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const c = Buffer.alloc(4); c.writeUInt32BE(crc(td));
  return Buffer.concat([len, td, c]);
};

function icon(size) {
  const bg = [0x11, 0x12, 0x14], line = [0x8b, 0x90, 0x98], amber = [0xe0, 0xa6, 0x4a];
  const s = size / 64;
  const lw = Math.max(1, Math.round(1.5 * s));
  const near = (v, c) => Math.abs(v - c * s) < lw / 2 + 0.01;
  const raw = Buffer.alloc((size * 3 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 3 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      const px = x + 0.5, py = y + 0.5;
      let c = bg; // 홈 화면 아이콘은 iOS 가 모서리를 둥글게 깎으므로 꽉 채운 사각형
      const inBox = px >= 14 * s - lw / 2 && px <= 50 * s + lw / 2 && py >= 14 * s - lw / 2 && py <= 50 * s + lw / 2;
      if (inBox && ([14, 26, 38, 50].some((g) => near(px, g)) || [14, 26, 38, 50].some((g) => near(py, g)))) c = line;
      if (px >= 27 * s && px <= 37 * s && py >= 27 * s && py <= 37 * s) c = amber;
      raw.set(c, y * (size * 3 + 1) + 1 + x * 3);
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0)),
  ]);
}

for (const [name, size] of [['apple-touch-icon.png', 180], ['icon-192.png', 192], ['icon-512.png', 512]]) {
  writeFileSync(new URL(`../public/${name}`, import.meta.url), icon(size));
  console.log('public/' + name, size);
}
