// Geometric architectural arch + Dubai RERA index dial mark in deep palm-teal and warm stone.
import { deflateSync, crc32 } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';

function number(n) {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n);
  return b;
}

function chunk(type, data) {
  const input = Buffer.concat([Buffer.from(type), data]);
  return Buffer.concat([number(data.length), input, number(crc32(input))]);
}

mkdirSync('icons', { recursive: true });

for (const n of [180, 192, 512]) {
  const data = Buffer.alloc((n * 3 + 1) * n);
  const cx = n / 2;
  const cy = n / 2;
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const nx = (x + 0.5 - cx) / (n * 0.5); // -1..1
      const ny = (y + 0.5 - cy) / (n * 0.5); // -1..1

      // Rounded-feel architectural badge on deep palm-teal (#285449)
      let color = 0x285449;

      // Outer subtle warm-gold frame border
      const box = Math.max(Math.abs(nx), Math.abs(ny));
      if (box > 0.84 && box < 0.89) {
        color = 0xb88635;
      }

      // Pointed Dubai arch silhouette (left/right pillars + pointed apex)
      const inPillars = Math.abs(nx) >= 0.34 && Math.abs(nx) <= 0.46 && ny >= -0.05 && ny <= 0.52;
      const archDist = Math.hypot(Math.abs(nx) - 0.14, ny + 0.05);
      const inArch = ny <= -0.04 && Math.abs(nx) <= 0.46 && archDist >= 0.47 && archDist <= 0.60;
      const inBase = ny >= 0.42 && ny <= 0.53 && Math.abs(nx) <= 0.56;

      // Rising RERA step bars inside the arch (warm ivory #f5f3ec + brass cap bar)
      const bar1 = nx >= -0.22 && nx <= -0.10 && ny >= 0.12 && ny <= 0.36;
      const bar2 = nx >= -0.05 && nx <= 0.07 && ny >= -0.02 && ny <= 0.36;
      const bar3 = nx >= 0.12 && nx <= 0.24 && ny >= -0.18 && ny <= 0.36;

      if (inPillars || inArch || inBase || bar1 || bar2) {
        color = 0xf5f3ec;
      } else if (bar3) {
        color = 0xe3b354;
      }

      data.writeUIntBE(color, y * (n * 3 + 1) + 1 + x * 3, 3);
    }
  }
  const png = Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', Buffer.concat([number(n), number(n), Buffer.from([8, 2, 0, 0, 0])])),
    chunk('IDAT', deflateSync(data)),
    chunk('IEND', Buffer.alloc(0))
  ]);
  writeFileSync('icons/app-' + n + '.png', png);
}
