import { buildNetwork, dijkstra, dist } from './lib/network.mjs';

const t0 = Date.now();
const net = await buildNetwork();
console.log('build ms:', Date.now() - t0);
console.log('stations:', net.stations.size, 'edges nodes:', net.adj.size, 'walk transfers:', net.transfers);
console.log('components:', net.components.length, 'sizes:', net.components.slice(0, 10).map((c) => c.length));

const list = [...net.stations.values()];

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
];

for (const [a, b] of tests) {
  const as = find(a);
  const bs = find(b);
  console.log('\n###', a, '->', b);
  if (!as.length || !bs.length) { console.log('  station not found', as.map((s) => s.name), bs.map((s) => s.name)); continue; }
  const A = as[0], B = bs[0];
  const r = dijkstra(net, A.id, B.id);
  if (!r) { console.log('  NO PATH between', A.name, A.id, 'and', B.name, B.id); continue; }
  const names = [net.stations.get(r.path[0]?.from || A.id).name, ...r.path.map((p) => net.stations.get(p.to).name)];
  const lines = [...new Set(r.path.map((p) => p.edge.line))];
  console.log(`  ${A.name} -> ${B.name} | ${r.distance.toFixed(1)} km | ${names.length} stations | lines: ${lines.join(', ')}`);
  console.log('  ', names.slice(0, 12).join(' > '), names.length > 12 ? '...' : '');
}
