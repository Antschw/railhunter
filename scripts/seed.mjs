import { randomBytes, scryptSync } from 'node:crypto';
import { getDb } from '../lib/db.ts';
import { computeRoute, getGraph } from '../lib/rail.ts';
import { normStationKey } from '../lib/railgraph.ts';

const DEMO_EMAIL = 'demo@railhunter.fr';
const DEMO_PASSWORD = 'demo1234';

function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const hash = scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

console.log('Construction du réseau ferré (SNCF + Île-de-France)…');
const graph = await getGraph();

const find = (name) => {
  const s = graph.stationByNormName.get(normStationKey(name));
  if (!s) throw new Error(`Gare introuvable : ${name}`);
  return s;
};

const db = getDb();
const now = new Date().toISOString();
const existingUser = db.prepare('SELECT id FROM users WHERE email = ?').get(DEMO_EMAIL);

let userId;
if (existingUser) {
  userId = existingUser.id;
  console.log('Compte démo déjà présent — mise à jour des trajets de démonstration.');
  db.prepare("DELETE FROM trips WHERE id LIKE 'demo-trip-%'").run();
} else {
  userId = 'demo-user';
  db.prepare('INSERT INTO users (id, email, name, password_hash, created_at) VALUES (?, ?, ?, ?, ?)').run(
    userId,
    DEMO_EMAIL,
    'Voyageur démo',
    hashPassword(DEMO_PASSWORD),
    now,
  );
  console.log('Compte démo créé.');
}

const demoTrips = [
  ['Paris Gare de Lyon', 'Marseille Saint-Charles', 'TGV', '2026-08-14'],
  ['Paris Montparnasse', 'Bordeaux Saint-Jean', 'TGV', '2026-07-22'],
  ['Paris Austerlitz', 'Briançon', 'Train de nuit', '2026-06-18'],
  ['Paris Austerlitz', 'Toulouse Matabiau', 'Train de nuit', '2026-05-09'],
  ['Saint-Germain-en-Laye', 'Marne-la-Vallée Chessy', 'Île-de-France', '2026-04-25'],
  ['Roissy-Aéroport-Charles-de-Gaulle 2-TGV (RER)', 'Saint-Rémy-lès-Chevreuse', 'Île-de-France', '2026-04-12'],
  ['Lyon Part Dieu', 'Annecy', 'TER', '2026-03-20'],
  ['Strasbourg', 'Colmar', 'TER', '2026-02-14'],
  ['Nantes', 'Rennes', 'TER', '2026-01-19'],
  ['Bordeaux Saint-Jean', 'Arcachon', 'TER', '2025-11-08'],
  ["Paris Bercy Bourgogne - Pays d'Auvergne", 'Clermont-Ferrand', 'Intercités', '2025-10-03'],
];

let created = 0;
for (let i = 0; i < demoTrips.length; i++) {
  const [fromName, toName, trainType, date] = demoTrips[i];
  const id = `demo-trip-${i + 1}`;

  const from = find(fromName);
  const to = find(toName);
  const route = await computeRoute(from.id, to.id, trainType);

  db.prepare(
    `INSERT INTO trips (id, user_id, from_id, from_name, to_id, to_name, date, train_type, distance_km, path, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    id,
    userId,
    from.id,
    from.name,
    to.id,
    to.name,
    date,
    trainType,
    route.distanceKm,
    JSON.stringify(route.path),
    new Date(Date.UTC(2026, 6, 1 + i)).toISOString(),
  );
  created++;
  console.log(`  + [${trainType}] ${from.name} → ${to.name} (${route.distanceKm} km)`);
}

console.log(`\n${created} trajets de démo enregistrés.`);
console.log(`Connexion : ${DEMO_EMAIL} / ${DEMO_PASSWORD}`);
