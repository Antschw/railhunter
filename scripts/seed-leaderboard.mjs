import { DatabaseSync } from 'node:sqlite';
import { randomBytes, scryptSync } from 'node:crypto';
import path from 'node:path';
import { computeRoute, getGraph } from '../lib/rail.ts';
import { normStationKey } from '../lib/railgraph.ts';

const dbPath = process.env.RAILHUNTER_DB ?? path.join(process.cwd(), 'data', 'rail.db');
const db = new DatabaseSync(dbPath);

function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const hash = scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

console.log('Chargement du graphe ferroviaire...');
const graph = await getGraph();

const findStation = (name) => {
  const s = graph.stationByNormName.get(normStationKey(name));
  if (!s) {
    console.warn(`Gare introuvable : ${name}`);
    return null;
  }
  return s;
};

// 7 nouveaux profils passionnés de train pour composer le Top 10 avec Jean, Julie et Démo
const communityProfiles = [
  {
    id: 'user-thomas',
    name: 'Thomas Dubreuil',
    email: 'thomas.dubreuil@railhunter.fr',
    trips: [
      ['Paris Gare de Lyon', 'Marseille Saint-Charles', 'TGV'],
      ['Paris Montparnasse', 'Rennes', 'TGV'],
      ['Paris Montparnasse', 'Bordeaux Saint-Jean', 'TGV'],
      ['Paris Gare de Lyon', 'Lyon Part Dieu', 'TGV'],
      ['Paris Gare de l\'Est', 'Strasbourg', 'TGV'],
      ['Paris Nord', 'Lille Flandres', 'TGV'],
      ['Marseille Saint-Charles', 'Nice Ville', 'TER'],
      ['Lyon Part Dieu', 'Marseille Saint-Charles', 'TGV'],
      ['Strasbourg', 'Colmar', 'TER'],
      ['Bordeaux Saint-Jean', 'Toulouse Matabiau', 'TER'],
      ['Rennes', 'Brest', 'TER'],
      ['Paris Montparnasse', 'Nantes', 'TGV'],
      ['Nantes', 'Le Croisic', 'TER'],
      ['Paris Gare de Lyon', 'Montpellier Saint-Roch', 'TGV'],
      ['Montpellier Saint-Roch', 'Perpignan', 'TER'],
    ]
  },
  {
    id: 'user-camille',
    name: 'Camille Martin',
    email: 'camille.martin@railhunter.fr',
    trips: [
      ['Toulouse Matabiau', 'Perpignan', 'TER'],
      ['Toulouse Matabiau', 'Bordeaux Saint-Jean', 'TER'],
      ['Bordeaux Saint-Jean', 'Bayonne', 'TER'],
      ['Bayonne', 'Pau', 'TER'],
      ['Pau', 'Tarbes', 'TER'],
      ['Tarbes', 'Toulouse Matabiau', 'TER'],
      ['Toulouse Matabiau', 'Rodez', 'TER'],
      ['Montpellier Saint-Roch', 'Nîmes', 'TER'],
      ['Nîmes', 'Avignon Centre', 'TER'],
      ['Avignon Centre', 'Marseille Saint-Charles', 'TER'],
      ['Marseille Saint-Charles', 'Toulon', 'TER'],
      ['Paris Austerlitz', 'Toulouse Matabiau', 'Train de nuit'],
    ]
  },
  {
    id: 'user-alexandre',
    name: 'Alexandre Leroy',
    email: 'alexandre.leroy@railhunter.fr',
    trips: [
      ['Paris Austerlitz', 'Briançon', 'Train de nuit'],
      ['Paris Austerlitz', 'Nice Ville', 'Train de nuit'],
      ['Paris Gare de l\'Est', 'Metz Ville', 'TGV'],
      ['Metz Ville', 'Nancy Ville', 'TER'],
      ['Nancy Ville', 'Strasbourg', 'TER'],
      ['Strasbourg', 'Mulhouse Ville', 'TER'],
      ['Mulhouse Ville', 'Besançon Franche-Comté TGV', 'TGV'],
      ['Dijon Ville', 'Besançon Viotte', 'TER'],
      ['Dijon Ville', 'Lyon Part Dieu', 'TER'],
      ['Lyon Part Dieu', 'Valence Ville', 'TER'],
      ['Valence Ville', 'Avignon Centre', 'TER'],
      ['Lyon Part Dieu', 'Grenoble', 'TER'],
      ['Grenoble', 'Chambéry - Challes-les-Eaux', 'TER'],
    ]
  },
  {
    id: 'user-sophie',
    name: 'Sophie Bernard',
    email: 'sophie.bernard@railhunter.fr',
    trips: [
      ['Paris Nord', 'Lille Flandres', 'TGV'],
      ['Lille Flandres', 'Dunkerque', 'TER'],
      ['Lille Flandres', 'Valenciennes', 'TER'],
      ['Lille Flandres', 'Amiens', 'TER'],
      ['Paris Nord', 'Amiens', 'TER'],
      ['Paris Nord', 'Creil', 'TER'],
      ['Paris Saint-Lazare', 'Rouen Rive Droite', 'TER'],
      ['Rouen Rive Droite', 'Le Havre', 'TER'],
      ['Paris Saint-Lazare', 'Caen', 'TER'],
      ['Caen', 'Cherbourg', 'TER'],
      ['Paris Montparnasse', 'Chartres', 'TER'],
      ['Chartres', 'Le Mans', 'TER'],
    ]
  },
  {
    id: 'user-lucas',
    name: 'Lucas Moreau',
    email: 'lucas.moreau@railhunter.fr',
    trips: [
      ['Paris Montparnasse', 'Rennes', 'TGV'],
      ['Rennes', 'Saint-Malo', 'TER'],
      ['Rennes', 'Vannes', 'TER'],
      ['Vannes', 'Lorient', 'TER'],
      ['Lorient', 'Quimper', 'TER'],
      ['Quimper', 'Brest', 'TER'],
      ['Brest', 'Morlaix', 'TER'],
      ['Morlaix', 'Saint-Brieuc', 'TER'],
      ['Saint-Brieuc', 'Rennes', 'TER'],
      ['Rennes', 'Nantes', 'TER'],
      ['Nantes', 'Angers Saint-Laud', 'TER'],
      ['Angers Saint-Laud', 'Le Mans', 'TER'],
    ]
  },
  {
    id: 'user-elodie',
    name: 'Élodie Petit',
    email: 'elodie.petit@railhunter.fr',
    trips: [
      ['Lyon Part Dieu', 'Annecy', 'TER'],
      ['Lyon Part Dieu', 'Chambéry - Challes-les-Eaux', 'TER'],
      ['Lyon Part Dieu', 'Grenoble', 'TER'],
      ['Chambéry - Challes-les-Eaux', 'Modane', 'TER'],
      ['Lyon Part Dieu', 'Bourg-en-Bresse', 'TER'],
      ['Bourg-en-Bresse', 'Lons-le-Saunier', 'TER'],
      ['Lons-le-Saunier', 'Besançon Viotte', 'TER'],
      ['Lyon Part Dieu', 'Saint-Étienne Châteaucreux', 'TER'],
      ['Saint-Étienne Châteaucreux', 'Le Puy-en-Velay', 'TER'],
      ['Paris Gare de Lyon', 'Lyon Part Dieu', 'TGV'],
    ]
  },
  {
    id: 'user-maxime',
    name: 'Maxime Roux',
    email: 'maxime.roux@railhunter.fr',
    trips: [
      ['Paris Bercy Bourgogne - Pays d\'Auvergne', 'Clermont-Ferrand', 'Intercités'],
      ['Clermont-Ferrand', 'Nîmes', 'TER'],
      ['Clermont-Ferrand', 'Aurillac', 'TER'],
      ['Clermont-Ferrand', 'Vichy', 'TER'],
      ['Vichy', 'Nevers', 'TER'],
      ['Nevers', 'Paris Bercy Bourgogne - Pays d\'Auvergne', 'Intercités'],
      ['Paris Austerlitz', 'Limoges Bénédictins', 'Intercités'],
      ['Limoges Bénédictins', 'Brive-la-Gaillarde', 'Intercités'],
      ['Brive-la-Gaillarde', 'Cahors', 'TER'],
      ['Cahors', 'Toulouse Matabiau', 'TER'],
    ]
  }
];

const now = new Date().toISOString();

for (const p of communityProfiles) {
  const existing = db.prepare('SELECT id FROM users WHERE id = ? OR email = ?').get(p.id, p.email);
  if (!existing) {
    db.prepare('INSERT INTO users (id, email, name, password_hash, created_at) VALUES (?, ?, ?, ?, ?)').run(
      p.id,
      p.email,
      p.name,
      hashPassword('password123'),
      now
    );
    console.log(`Utilisateur créé : ${p.name}`);
  }

  // Insert trips if not already present
  let tripIndex = 1;
  for (const [fromName, toName, trainType] of p.trips) {
    const tripId = `${p.id}-trip-${tripIndex++}`;
    const tripExisting = db.prepare('SELECT id FROM trips WHERE id = ?').get(tripId);
    if (tripExisting) continue;

    const from = findStation(fromName);
    const to = findStation(toName);
    if (!from || !to) continue;

    try {
      const route = await computeRoute(from.id, to.id, trainType);
      db.prepare(
        `INSERT INTO trips (id, user_id, network, from_id, from_name, to_id, to_name, date, train_type, distance_km, path, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        tripId,
        p.id,
        'national',
        from.id,
        from.name,
        to.id,
        to.name,
        '2026-05-15',
        trainType,
        route.distanceKm,
        JSON.stringify(route.path),
        now
      );
      console.log(`  + ${p.name}: [${trainType}] ${from.name} → ${to.name} (${route.distanceKm} km)`);
    } catch (err) {
      console.warn(`Erreur calcul trajet ${fromName} -> ${toName}:`, err.message);
    }
  }
}

console.log('Seed leaderboard terminé avec succès !');
