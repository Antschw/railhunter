import { readFile } from 'node:fs/promises';

export const R = 6371000;
export const rad = (d) => (d * Math.PI) / 180;
export function dist(a, b) {
  const dLat = rad(b[1] - a[1]);
  const dLon = rad(b[0] - a[0]);
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}
export function polyLen(c) {
  let l = 0;
  for (let i = 1; i < c.length; i++) l += dist(c[i - 1], c[i]);
  return l;
}
export function parsePk(pk) {
  if (!pk) return null;
  const m = /^(-?\d+)([+-])(\d+)$/.exec(pk.trim());
  if (!m) return null;
  const km = Number(m[1]);
  const mtr = Number(m[3]);
  return m[2] === '-' ? km * 1000 - mtr : km * 1000 + mtr;
}
export function pointAtFraction(coords, frac) {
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

// Union-find
class DSU {
  constructor(n) { this.p = Array.from({ length: n }, (_, i) => i); }
  find(x) { while (this.p[x] !== x) { this.p[x] = this.p[this.p[x]]; x = this.p[x]; } return x; }
  union(a, b) { a = this.find(a); b = this.find(b); if (a !== b) this.p[b] = a; }
}

export async function buildNetwork() {
  const linesRaw = JSON.parse(await readFile('data/raw/lignes-rfn.geojson', 'utf8'));
  const stationsRaw = JSON.parse(await readFile('data/raw/gares.geojson', 'utf8'));

  // ---- line groups ----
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
  for (const g of groups.values()) {
    g.parts.sort((a, b) => a.pkMin - b.pkMin || a.pkMax - b.pkMax);
    const uniq = [];
    for (const p of g.parts) {
      const prev = uniq.at(-1);
      if (prev && Math.abs(prev.pkMin - p.pkMin) < 1 && Math.abs(prev.pkMax - p.pkMax) < 1) {
        if (p.coords.length > prev.coords.length) uniq[uniq.length - 1] = p;
      } else uniq.push(p);
    }
    g.parts = uniq;
    g.pkStart = g.parts[0].pkMin;
    g.pkEnd = Math.max(...g.parts.map((p) => p.pkMax));
  }

  // ---- raw station rows ----
  const rows = stationsRaw.features.filter((f) => f.properties.voyageurs === 'O').map((f) => ({
    props: f.properties,
    lon: f.properties.x_wgs84,
    lat: f.properties.y_wgs84,
  }));

  // cluster by idgaia first
  const byId = new Map();
  for (const r of rows) {
    const id = r.props.idgaia;
    if (!byId.has(id)) byId.set(id, []);
    byId.get(id).push(r);
  }
  const base = [...byId.entries()].map(([id, rs]) => ({
    id,
    lon: rs.reduce((s, r) => s + r.lon, 0) / rs.length,
    lat: rs.reduce((s, r) => s + r.lat, 0) / rs.length,
    rows: rs,
  }));

  // then cluster physically close bases (< 220 m)
  const dsu = new DSU(base.length);
  for (let i = 0; i < base.length; i++) {
    for (let j = i + 1; j < base.length; j++) {
      if (Math.abs(base[i].lat - base[j].lat) > 0.005) continue;
      if (Math.abs(base[i].lon - base[j].lon) > 0.008) continue;
      if (dist([base[i].lon, base[i].lat], [base[j].lon, base[j].lat]) < 220) dsu.union(i, j);
    }
  }
  const clusters = new Map();
  base.forEach((b, i) => {
    const root = dsu.find(i);
    if (!clusters.has(root)) clusters.set(root, []);
    clusters.get(root).push(b);
  });

  const stations = new Map();
  let cid = 0;
  for (const members of clusters.values()) {
    const lon = members.reduce((s, b) => s + b.lon, 0) / members.length;
    const lat = members.reduce((s, b) => s + b.lat, 0) / members.length;
    const names = members.flatMap((b) => b.rows.map((r) => r.props.libelle));
    const name = [...names].sort((a, b) => a.length - b.length || a.localeCompare(b))[0];
    const id = 'S' + (cid++).toString(36).padStart(3, '0');
    stations.set(id, {
      id, name, lon, lat,
      commune: members.flatMap((b) => b.rows.map((r) => r.props.commune)).sort((a, b) => a.length - b.length)[0],
      aliases: [...new Set(names)],
      rows: members.flatMap((b) => b.rows),
      memberships: [],
    });
  }

  // ---- memberships with pk calibration ----
  let dropped = 0;
  for (const st of stations.values()) {
    for (const r of st.rows) {
      const p = r.props;
      const key = p.code_ligne + '-' + p.rg_troncon;
      const g = groups.get(key);
      if (!g) continue;
      const pk = parsePk(p.pk);
      if (pk == null) continue;
      let part = g.parts.find((x) => pk >= x.pkMin - 5 && pk <= x.pkMax + 5);
      let exact = true;
      if (!part) { part = g.parts.find((x) => pk >= x.pkMin - 500 && pk <= x.pkMax + 500); exact = false; }
      if (!part) { dropped++; continue; }
      const frac = (pk - part.pkMin) / Math.max(1, part.pkMax - part.pkMin);
      const pos = pointAtFraction(part.coords, frac);
      const err = dist([r.lon, r.lat], pos);
      if (err > 2000) { dropped++; continue; }
      st.memberships.push({ key, pk, pos, err, part, exact, rowLon: r.lon, rowLat: r.lat });
    }
  }

  // ---- graph ----
  const adj = new Map();
  const addEdge = (a, b, w, info) => {
    if (a === b) return;
    if (!adj.has(a)) adj.set(a, []);
    if (!adj.has(b)) adj.set(b, []);
    adj.get(a).push({ to: b, w, ...info });
    adj.get(b).push({ to: a, w, ...info, rev: true });
  };

  for (const g of groups.values()) {
    const members = [];
    for (const st of stations.values()) {
      for (const m of st.memberships) if (m.key === g.key) members.push({ st, m });
    }
    members.sort((a, b) => a.m.pk - b.m.pk);
    // dedupe same station multiple rows
    const seq = [];
    for (const x of members) if (!seq.length || seq.at(-1).st.id !== x.st.id) seq.push(x);
    for (let i = 1; i < seq.length; i++) {
      const A = seq[i - 1];
      const B = seq[i];
      const w = Math.abs(B.m.pk - A.m.pk) / 1000;
      if (w <= 0.001 || w > 500) continue;
      addEdge(A.st.id, B.st.id, w, { line: g.key, pkA: A.m.pk, pkB: B.m.pk, a: A.st.id, b: B.st.id });
    }
  }

  // ---- walk transfers between nearby distinct stations (gaps in dedupe) ----
  const list = [...stations.values()];
  let transfers = 0;
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      if (Math.abs(list[i].lat - list[j].lat) > 0.005) continue;
      if (Math.abs(list[i].lon - list[j].lon) > 0.008) continue;
      const d = dist([list[i].lon, list[i].lat], [list[j].lon, list[j].lat]);
      if (d > 0 && d < 600) {
        addEdge(list[i].id, list[j].id, Math.max(0.05, d / 1000), { line: 'WALK', pkA: null, pkB: null, a: list[i].id, b: list[j].id });
        transfers++;
      }
    }
  }

  // ---- components ----
  const seen = new Set();
  const components = [];
  for (const id of adj.keys()) {
    if (seen.has(id)) continue;
    const stack = [id];
    const comp = [];
    seen.add(id);
    while (stack.length) {
      const u = stack.pop();
      comp.push(u);
      for (const e of adj.get(u) || []) if (!seen.has(e.to)) { seen.add(e.to); stack.push(e.to); }
    }
    components.push(comp);
  }
  components.sort((a, b) => b.length - a.length);

  return { groups, stations, adj, components, dropped, transfers };
}

export function dijkstra(net, start, end) {
  const d = new Map([[start, 0]]);
  const prev = new Map();
  const done = new Set();
  const pq = [[0, start]];
  while (pq.length) {
    let bi = 0;
    for (let i = 1; i < pq.length; i++) if (pq[i][0] < pq[bi][0]) bi = i;
    const [cd, u] = pq.splice(bi, 1)[0];
    if (done.has(u)) continue;
    done.add(u);
    if (u === end) break;
    for (const e of net.adj.get(u) || []) {
      const nd = cd + e.w;
      if (nd < (d.get(e.to) ?? Infinity)) {
        d.set(e.to, nd);
        prev.set(e.to, { from: u, edge: e });
        pq.push([nd, e.to]);
      }
    }
  }
  if (start !== end && !prev.has(end)) return null;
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
