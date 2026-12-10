import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { PNG } = require('pngjs');
import fs from 'node:fs';

const file = process.argv[2];
const points = JSON.parse(fs.readFileSync(process.argv[3], 'utf8'));
const png = PNG.sync.read(fs.readFileSync(file));
const { width, data } = png;

function px(x, y) {
  const i = (y * width + x) * 4;
  return [data[i], data[i + 1], data[i + 2]];
}

for (const p of points) {
  let best = null;
  const seen = new Map();
  for (let dy = -5; dy <= 5; dy++) {
    for (let dx = -5; dx <= 5; dx++) {
      const c = px(p.x + dx, p.y + dy);
      const sat = Math.max(...c) - Math.min(...c);
      const key = c.join(',');
      seen.set(key, (seen.get(key) ?? 0) + 1);
      if (!best || sat > best.sat) best = { c, sat, dx, dy };
    }
  }
  const top = [...seen.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4);
  console.log(p.type, `@${p.x},${p.y}`, 'center', px(p.x, p.y), 'mostSaturated', best, 'top', top);
}
