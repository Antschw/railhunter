import { buildRailGraph, shortestPath, simplify } from './lib/railgraph.mjs';

const t0 = Date.now();
const g = await buildRailGraph({ onlyActive: true });
console.log('build ms:', Date.now() - t0, 'total nodes:', g.coords.length);

const list = [...g.stations.values()];
function find(q) {
  const n = q.toLowerCase().replace(/gare de /g, '').replace(/\s+/g, '-');
  const scored = list.map((s) => {
    const name = s.name.toLowerCase();
    const aliases = s.aliases.map((a) => a.toLowerCase());
    let score = 0;
    if (name === n) score = 100;
    else if (aliases.includes(n)) score = 95;
    else if (name.startsWith(n)) score = 80;
    else if (name.includes(n)) score = 60;
    else if (n.includes(name)) score = 50;
    return { s, score };
  }).filter((x) => x.score > 0).sort((a, b) => b.score - a.score);
  return scored.slice(0, 3).map((x) => x.s);
}

const tests = [
  ['Paris-Gare-de-Lyon', 'Marseille-St-Charles'],
  ['Paris-Montparnasse', 'Bordeaux-St-Jean'],
  ['Paris-Nord', 'Lille-Flandres'],
  ['Lyon-Part-Dieu', 'Marseille-St-Charles'],
  ['Strasbourg-Ville', 'Colmar'],
  ['Nantes', 'Rennes'],
  ['Toulouse-Matabiau', 'Montpellier-St-Roch'],
  ['Nice-Ville', 'Marseille-St-Charles'],
  ['Quimper', 'Paris-Montparnasse'],
  ['Calais-Ville', 'Paris-Nord'],
  ['Brest', 'Paris-Montparnasse'],
  ['Dijon-Ville', 'Lyon-Part-Dieu'],
  ['Clermont-Ferrand', 'Lyon-Part-Dieu'],
  ['Bordeaux-St-Jean', 'Toulouse-Matabiau'],
  ['Rouen-Rive-Droite', 'Paris-St-Lazare'],
  ['Amiens', 'Paris-Nord'],
  ['Paris-Gare-de-Lyon', 'Lyon-Part-Dieu'],
  ['Paris-Montparnasse', 'Rennes'],
  ['Lille-Flandres', 'Bordeaux-St-Jean'],
  ['Marseille-St-Charles', 'Nice-Ville'],
  ['Paris-Gare-de-Lyon', 'Perpignan'],
  ['Paris-Montparnasse', 'Nantes'],
];

for (const [a, b] of tests) {
  const as = find(a), bs = find(b);
  console.log('\n###', a, '->', b);
  if (!as.length || !bs.length) { console.log('  not found:', as.map((s) => s.name), bs.map((s) => s.name)); continue; }
  const A = as[0], B = bs[0];
  const t = Date.now();
  const r = shortestPath(g, A.sid, B.sid);
  if (!r) { console.log('  NO PATH', A.name, B.name); continue; }
  const pts = simplify(r.nodes.map((n) => g.coords[n]), 8);
  console.log(`  ${A.name} -> ${B.name} | ${r.distance.toFixed(1)} km | ${r.nodes.length} nodes -> ${pts.length} pts | ${Date.now() - t} ms | snap ${A.snapDist.toFixed(0)}m/${B.snapDist.toFixed(0)}m`);
}
