import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { PNG } = require('pngjs');
import fs from 'node:fs';

const file = process.argv[2];
const png = PNG.sync.read(fs.readFileSync(file));
const { width, height, data } = png;

const targets = {
  TGV: [225, 29, 72],
  TER: [22, 163, 74],
  Intercites: [2, 132, 199],
  Eurostar: [124, 58, 237],
  Autre: [217, 119, 6],
  network: [183, 195, 212],
  water: [214, 228, 241],
  paper: [238, 242, 246],
};

const counts = Object.fromEntries(Object.keys(targets).map((k) => [k, 0]));
const colors = new Map();
let sampled = 0;
// Map region only: x >= 404 (sidebar is 404 wide), y >= 65.
for (let y = 65; y < height; y++) {
  for (let x = 404; x < width; x++) {
    const i = (y * width + x) * 4;
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    sampled++;
    const key = `${r >> 3},${g >> 3},${b >> 3}`;
    colors.set(key, (colors.get(key) ?? 0) + 1);
    for (const [name, [tr, tg, tb]] of Object.entries(targets)) {
      if (Math.abs(r - tr) <= 18 && Math.abs(g - tg) <= 18 && Math.abs(b - tb) <= 18) {
        counts[name]++;
      }
    }
  }
}
const top = [...colors.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12);
console.log(JSON.stringify({ width, height, sampled, counts, distinctColors: colors.size, top }, null, 2));
