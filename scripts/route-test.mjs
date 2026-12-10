import { readFile, writeFile } from 'node:fs/promises';

// ---------- geo utils ----------
const R = 6371000;
const rad = (d) => (d * Math.PI) / 180;
function dist(a, b) {
  const dLat = rad(b[1] - a[1]);
  const dLon = rad(b[0] - a[0]);
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}
function polyLen(c) {
  let l = 0;
  for (let i = 1; i < c.length; i++) l += dist(c[i - 1], c[i]);
  return l;
}
function parsePk(pk) {
  if (!pk) return null;
  const m = /^(-?\d+)([+-])(\d+)$/.exec(pk.trim());
  if (!m) return null;
  const km = Number(m[1]);
  const mtr = Number(m[3]);
  return m[2] === '-' ? km * 1000 - mtr : km * 1000 + mtr;
}
function pointAtFraction(coords, frac) {
  if (coords.length === 1) return coords[0];
  const total = polyLen(coords);
  let target = total * Math.min(1, Math.max(0, frac));
  for (let i = 1; i < coords.length; i++) {
    const d = dist(coords[i - 1], coords[i]);
    if (target <= d) {
      const t = d === 0 ? 0 : target / d;
      return [coords[i - 1][0] + (coords[i][0] - coords[i - 1][0]) * t, coords[i - 1][1] + (coords[i][1] - coords[i - 1][1]) * t];
    }
    target -= d;
  }
  return coords.at(-1);
}

// ---------- load ----------
const linesRaw = JSON.parse(await readFile('data/raw/lignes-rfn.geojson', 'utf8'));
const stationsRaw = JSON.parse(await readFile('data/raw/gares.geojson', 'utf8'));

// ---------- build line groups ----------
const groups = new Map();
for (const f of linesRaw.features) {
  const p = f.properties;
  const key = p.code_ligne + '-' + p.rg_troncon;
  const pkA = parsePk(p.pk_debut_r);
  const pkB = parsePk(p.pk_fin_r);
  if (pkA == null || pkB == null) continue;
  let coords = f.geometry.coordinates;
  if (pkA > pkB) coords = [...coords].reverse();
  if (!groups.has(key)) groups.set(key, { key, code: p.code_ligne, troncon: p.rg_troncon, parts: [], mnemo: p.mnemo });
  groups.get(key).parts.push({ pkMin: Math.min(pkA, pkB), pkMax: Math.max(pkA, pkB), coords });
}

let overlapGroups = 0;
let gapGroups = 0;
for (const g of groups.values()) {
  g.parts.sort((a, b) => a.pkMin - b.pkMin || a.pkMax - b.pkMax);
  // drop exact duplicate ranges (keep longest geometry)
  const uniq = [];
  for (const p of g.parts) {
    const prev = uniq.at(-1);
    if (prev && Math.abs(prev.pkMin - p.pkMin) < 1 && Math.abs(prev.pkMax - p.pkMax) < 1) {
      if (p.coords.length > prev.coords.length) uniq[uniq.length - 1] = p;
    } else uniq.push(p);
  }
  g.parts = uniq;
  let overlaps = 0;
  let gaps = 0;
  for (let i = 1; i < g.parts.length; i++) {
    if (g.parts[i].pkMin < g.parts[i - 1].pkMax - 5) overlaps++;
    if (g.parts[i].pkMin > g.parts[i - 1].pkMax + 5) gaps++;
  }
  if (overlaps) overlapGroups++;
  if (gaps) gapGroups++;
  g.pkStart = g.parts[0].pkMin;
  g.pkEnd = Math.max(...g.parts.map((p) => p.pkMax));
  g.overlaps = overlaps;
  g.gaps = gaps;
}
console.log('line groups:', groups.size, 'with overlaps:', overlapGroups, 'with gaps:', gapGroups);

// ---------- stations ----------
const stationMap = new Map(); // idgaia -> station
for (const f of stationsRaw.features) {
  const p = f.properties;
  if (p.voyageurs !== 'O') continue;
  const id = p.idgaia;
  if (!stationMap.has(id)) {
    stationMap.set(id, {
      id,
      name: p.libelle,
      commune: p.commune,
      dept: p.departemen,
      lon: p.x_wgs84,
      lat: p.y_wgs84,
      memberships: [],
    });
  }
}
console.log('physical stations:', stationMap.size);

// memberships with pk-derived position + validation
let dropped = 0;
let kept = 0;
for (const f of stationsRaw.features) {
  const p = f.properties;
  if (p.voyageurs !== 'O') continue;
  const st = stationMap.get(p.idgaia);
  const key = p.code_ligne + '-' + p.rg_troncon;
  const g = groups.get(key);
  if (!g) continue;
  const pk = parsePk(p.pk);
  if (pk == null) continue;
  const part = g.parts.find((x) => pk >= x.pkMin - 5 && pk <= x.pkMax + 5) || g.parts.find((x) => pk >= x.pkMin - 500 && pk <= x.pkMax + 500);
  if (!part) { dropped++; continue; }
  const frac = (pk - part.pkMin) / Math.max(1, part.pkMax - part.pkMin);
  const pos = pointAtFraction(part.coords, frac);
  const err = dist([st.lon, st.lat], pos);
  if (err > 2000) { dropped++; continue; }
  st.memberships.push({ key, pk, pos, err, part });
  kept++;
}
console.log('memberships kept:', kept, 'dropped (bad pk/position):', dropped);
const noMembership = [...stationMap.values()].filter((s) => s.memberships.length === 0);
console.log('stations without valid membership:', noMembership.length);
console.log(noMembership.slice(0, 10).map((s) => s.name));

// ---------- graph ----------
const adj = new Map();
function addEdge(a, b, w, info) {
  if (!adj.has(a)) adj.set(a, []);
  if (!adj.has(b)) adj.set(b, []);
  adj.get(a).push({ to: b, w, ...info });
  adj.get(b).push({ to: a, w, ...info, rev: true });
}
let edges = 0;
for (const g of groups.values()) {
  const members = [];
  for (const st of stationMap.values()) {
    for (const m of st.memberships) if (m.key === g.key) members.push({ st, m });
  }
  members.sort((a, b) => a.m.pk - b.m.pk);
  for (let i = 1; i < members.length; i++) {
    const A = members[i - 1];
    const B = members[i];
    if (A.st.id === B.st.id) continue;
    const w = Math.abs(B.m.pk - A.m.pk) / 1000;
    if (w <= 0 || w > 400) continue;
    addEdge(A.st.id, B.st.id, w, { line: g.key, pkA: A.m.pk, pkB: B.m.pk });
    edges++;
  }
}
console.log('graph edges:', edges, 'nodes with edges:', adj.size);

// ---------- dijkstra ----------
function dijkstra(start, end) {
  const d = new Map([[start, 0]]);
  const prev = new Map();
  const done = new Set();
  const pq = [[0, start]];
  while (pq.length) {
    pq.sort((a, b) => a[0] - b[0]);
    const [cd, u] = pq.shift();
    if (done.has(u)) continue;
    done.add(u);
    if (u === end) break;
    for (const e of adj.get(u) || []) {
      const nd = cd + e.w;
      if (nd < (d.get(e.to) ?? Infinity)) {
        d.set(e.to, nd);
        prev.set(e.to, { from: u, edge: e });
        pq.push([nd, e.to]);
      }
    }
  }
  if (!prev.has(end) && start !== end) return null;
  const path = [];
  let cur = end;
  while (cur !== start) {
    const p = prev.get(cur);
    if (!p) return null;
    path.unshift({ from: p.from, to: cur, edge: p.edge });
    cur = p.from;
  }
  return { distance: d.get(end), path };
}

function findStation(query) {
  const q = query.toLowerCase();
  const exact = [...stationMap.values()].filter((s) => s.name.toLowerCase() === q);
  if (exact.length) return exact;
  return [...stationMap.values()].filter((s) => s.name.toLowerCase().includes(q));
}

const tests = [
  ['Paris Gare de Lyon', 'Marseille-St-Charles'],
  ['Paris Montparnasse', 'Bordeaux-St-Jean'],
  ['Paris Nord', 'Lille-Flandres'],
  ['Lyon Part-Dieu', 'Marseille-St-Charles'],
  ['Strasbourg', 'Colmar'],
  ['Nantes', 'Rennes'],
  ['Toulouse-Matabiau', 'Montpellier-St-Roch'],
  ['Nice-Ville', 'Marseille-St-Charles'],
  ['Quimper', 'Paris Montparnasse'],
  ['Calais-Ville', 'Paris Nord'],
  ['Brest', 'Paris Montparnasse'],
  ['Dijon-Ville', 'Lyon Part-Dieu'],
  ['Clermont-Ferrand', 'Lyon Part-Dieu'],
  ['Bordeaux-St-Jean', 'Toulouse-Matabiau'],
  ['Rouen-Rive-Droite', 'Paris St-Lazare'],
  ['Amiens', 'Paris Nord'],
];

for (const [a, b] of tests) {
  const as = findStation(a);
  const bs = findStation(b);
  console.log('\n###', a, '->', b);
  console.log('  candidates A:', as.slice(0, 3).map((s) => s.name + ' (' + s.id.slice(0, 8) + ')'));
  console.log('  candidates B:', bs.slice(0, 3).map((s) => s.name + ' (' + s.id.slice(0, 8) + ')'));
  if (!as.length || !bs.length) continue;
  const r = dijkstra(as[0].id, bs[0].id);
  if (!r) { console.log('  NO PATH'); continue; }
  const names = [stationMap.get(r.path[0]?.from || as[0].id).name, ...r.path.map((p) => stationMap.get(p.to).name)];
  console.log('  km:', r.distance.toFixed(1), '| stations:', names.length, '|', names.slice(0, 14).join(' > '), names.length > 14 ? '...' : '');
  const lines = [...new Set(r.path.map((p) => p.edge.line))];
  console.log('  lines:', lines.join(', '));
}

// save graph summary for later
await writeFile('data/routing-test.json', JSON.stringify({
  groups: [...groups.values()].map((g) => ({ key: g.key, code: g.code, troncon: g.troncon, parts: g.parts.length, pkStart: g.pkStart, pkEnd: g.pkEnd, gaps: g.gaps, overlaps: g.overlaps })),
}, null, 0));
