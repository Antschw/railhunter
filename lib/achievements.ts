import type { Trip, Station } from './types.ts';
import {
  getRegionFromCoordinates,
  getStationRegion,
  isInternationalStation,
  REGIONS_METRO,
  TOTAL_NATIONAL_NETWORK_KM,
} from './regions.ts';
import { computeUniqueNetworkKm } from './trips.ts';
import {
  BOTTOM_10_PCT_MAX_RIDERSHIP,
  getStationRidershipInfo,
  isLowRidershipStation,
} from './low-ridership-stations.ts';

export interface Achievement {
  id: string;
  title: string;
  description: string;
  icon: string;
  unlocked: boolean;
  progress: number; // 0 to 1
  progressLabel: string;
  badgeTone: 'bronze' | 'silver' | 'gold' | 'diamond' | 'special';
}

export function computeAchievements(
  trips: Trip[],
  stations?: Station[],
): {
  achievements: Achievement[];
  unlockedCount: number;
  totalCount: number;
} {
  const uniqueKm = computeUniqueNetworkKm(trips);
  let totalKm = 0;
  let hasNightTrain = false;
  let hasTransilien = false;
  let hasTer = false;
  let hasInternational = false;
  let hasBretagne = false;
  let hasGrandEst = false;
  let bestLowStation: { name: string; ridership: number } | null = null;

  // Index dynamic stations if provided
  const stationsById = new Map<string, Station>();
  const stationsByName = new Map<string, Station>();
  if (stations && stations.length > 0) {
    for (const s of stations) {
      if (s.id) stationsById.set(s.id, s);
      if (s.name) {
        const norm = s.name.toLowerCase().trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
        stationsByName.set(norm, s);
      }
    }
  }

  const visitedRegions = new Set<string>();

  for (const t of trips) {
    totalKm += t.distanceKm;

    const trainTypeLower = (t.trainType || '').toLowerCase();
    const lineNameLower = (t.lineName || '').toLowerCase();

    // Night train
    if (trainTypeLower.includes('nuit') || t.trainType === 'Train de nuit') {
      hasNightTrain = true;
    }

    // Transilien / IDF
    if (
      t.network === 'idf' ||
      trainTypeLower.includes('transilien') ||
      t.trainType === 'Transilien' ||
      t.trainType === 'Île-de-France' ||
      lineNameLower.includes('transilien') ||
      lineNameLower.startsWith('train ')
    ) {
      hasTransilien = true;
    }

    // TER
    if (t.trainType === 'TER' || trainTypeLower.includes('ter')) {
      hasTer = true;
    }

    // Connaisseur: check destination station against the bottom 10% least frequented stations
    let destInfo = getStationRidershipInfo(t.toId, t.toName);
    if (!destInfo && stations && stations.length > 0) {
      const match =
        (t.toId ? stationsById.get(t.toId) : undefined) ||
        (t.toName
          ? stationsByName.get(t.toName.toLowerCase().trim().normalize('NFD').replace(/[\u0300-\u036f]/g, ''))
          : undefined);
      if (match && typeof match.ridership === 'number' && match.ridership <= BOTTOM_10_PCT_MAX_RIDERSHIP) {
        destInfo = { name: match.name, ridership: match.ridership };
      }
    }
    // Also check origin as destination of a return trip if not found yet
    if (!destInfo) {
      destInfo = getStationRidershipInfo(t.fromId, t.fromName);
      if (!destInfo && stations && stations.length > 0) {
        const match =
          (t.fromId ? stationsById.get(t.fromId) : undefined) ||
          (t.fromName
            ? stationsByName.get(t.fromName.toLowerCase().trim().normalize('NFD').replace(/[\u0300-\u036f]/g, ''))
            : undefined);
        if (match && typeof match.ridership === 'number' && match.ridership <= BOTTOM_10_PCT_MAX_RIDERSHIP) {
          destInfo = { name: match.name, ridership: match.ridership };
        }
      }
    }

    if (destInfo) {
      if (!bestLowStation || destInfo.ridership < bestLowStation.ridership) {
        bestLowStation = destInfo;
      }
    }

    // Regions detection from station endpoints and traversed route coordinates
    const fromRegion = getStationRegion(t.fromName, t.path?.[0]?.[0], t.path?.[0]?.[1]);
    const toRegion = getStationRegion(t.toName, t.path?.[t.path.length - 1]?.[0], t.path?.[t.path.length - 1]?.[1]);

    if (fromRegion && fromRegion !== 'International') visitedRegions.add(fromRegion);
    if (toRegion && toRegion !== 'International') visitedRegions.add(toRegion);

    if (t.path && Array.isArray(t.path)) {
      for (const pt of t.path) {
        const r = getRegionFromCoordinates(pt[0], pt[1]);
        if (r && r !== 'International') {
          visitedRegions.add(r);
        }
      }
    }

    if (fromRegion === 'Bretagne' || toRegion === 'Bretagne') {
      hasBretagne = true;
    }
    if (fromRegion === 'Grand Est' || toRegion === 'Grand Est') {
      hasGrandEst = true;
    }

    // International
    if (
      fromRegion === 'International' ||
      toRegion === 'International' ||
      isInternationalStation(t.fromName, t.fromId) ||
      isInternationalStation(t.toName, t.toId) ||
      trainTypeLower.includes('eurostar')
    ) {
      hasInternational = true;
    }
  }

  if (visitedRegions.has('Bretagne')) hasBretagne = true;
  if (visitedRegions.has('Grand Est')) hasGrandEst = true;

  // 10% of network
  const network10PctKm = TOTAL_NATIONAL_NETWORK_KM * 0.1; // 2 708 km
  // 75% of network
  const network75PctKm = TOTAL_NATIONAL_NETWORK_KM * 0.75; // 20 310 km

  // Total metropolitan regions count on national RFN network: 12 regions
  const requiredRegions = REGIONS_METRO;
  const matchedRegionsCount = requiredRegions.filter((r) => visitedRegions.has(r.name)).length;
  const hasAllRegions = matchedRegionsCount >= requiredRegions.length;
  const hasConnaisseur = bestLowStation !== null;

  const achievements: Achievement[] = [
    {
      id: 'voyageur',
      title: 'Voyageur',
      description: 'Parcourir plus de 1 000 km de lignes uniques en train.',
      icon: '🧳',
      unlocked: uniqueKm >= 1000,
      progress: Math.min(1, uniqueKm / 1000),
      progressLabel: `${Math.round(uniqueKm)} / 1 000 km`,
      badgeTone: 'bronze',
    },
    {
      id: 'grand-voyageur',
      title: 'Grand voyageur',
      description: 'Parcourir plus de 3 000 km de lignes uniques en train.',
      icon: '🌟',
      unlocked: uniqueKm >= 3000,
      progress: Math.min(1, uniqueKm / 3000),
      progressLabel: `${Math.round(uniqueKm)} / 3 000 km`,
      badgeTone: 'silver',
    },
    {
      id: 'explorateur',
      title: 'Explorateur',
      description: 'Parcourir plus de 10 % du réseau ferré national.',
      icon: '🧭',
      unlocked: uniqueKm >= network10PctKm,
      progress: Math.min(1, uniqueKm / network10PctKm),
      progressLabel: `${((uniqueKm / TOTAL_NATIONAL_NETWORK_KM) * 100).toFixed(1)} % / 10 %`,
      badgeTone: 'gold',
    },
    {
      id: 'christophe-colomb',
      title: 'Le Christophe Colomb du rail',
      description: 'Parcourir plus de 75 % de l’ensemble du réseau ferré.',
      icon: '👑',
      unlocked: uniqueKm >= network75PctKm,
      progress: Math.min(1, uniqueKm / network75PctKm),
      progressLabel: `${((uniqueKm / TOTAL_NATIONAL_NETWORK_KM) * 100).toFixed(1)} % / 75 %`,
      badgeTone: 'diamond',
    },
    {
      id: 'noctambule',
      title: 'Noctambule',
      description: 'Effectuer au moins un trajet en train de nuit.',
      icon: '🌙',
      unlocked: hasNightTrain,
      progress: hasNightTrain ? 1 : 0,
      progressLabel: hasNightTrain ? 'Débloqué !' : '0 / 1 trajet',
      badgeTone: 'special',
    },
    {
      id: 'francilien',
      title: 'Francilien',
      description: 'Effectuer au moins un trajet sur le réseau Transilien ou Île-de-France.',
      icon: '🥖',
      unlocked: hasTransilien,
      progress: hasTransilien ? 1 : 0,
      progressLabel: hasTransilien ? 'Débloqué !' : '0 / 1 trajet',
      badgeTone: 'bronze',
    },
    {
      id: 'presque-breton',
      title: 'Presque Breton',
      description: 'Effectuer au moins un trajet dans la région Bretagne.',
      icon: '🥞',
      unlocked: hasBretagne,
      progress: hasBretagne ? 1 : 0,
      progressLabel: hasBretagne ? 'Débloqué !' : '0 / 1 trajet',
      badgeTone: 'silver',
    },
    {
      id: 'hop-la',
      title: 'Hop Là !',
      description: 'Effectuer au moins un trajet dans la région Grand Est.',
      icon: '🥨',
      unlocked: hasGrandEst,
      progress: hasGrandEst ? 1 : 0,
      progressLabel: hasGrandEst ? 'Débloqué !' : '0 / 1 trajet',
      badgeTone: 'silver',
    },
    {
      id: 'franchouillard',
      title: 'Franchouillard',
      description: 'Effectuer au moins un trajet en TER sur les lignes régionales.',
      icon: '🍷',
      unlocked: hasTer,
      progress: hasTer ? 1 : 0,
      progressLabel: hasTer ? 'Débloqué !' : '0 / 1 trajet',
      badgeTone: 'bronze',
    },
    {
      id: 'connaisseur',
      title: 'Connaisseur',
      description: 'Avoir dans sa liste de destination une gare qui fait partie du top 10 % avec le moins de voyageurs par an.',
      icon: '🧐',
      unlocked: hasConnaisseur,
      progress: hasConnaisseur ? 1 : 0,
      progressLabel: hasConnaisseur
        ? `Débloqué ! (${bestLowStation?.name} · ${bestLowStation?.ridership.toLocaleString('fr-FR')} voy./an)`
        : '0 / 1 gare confidentielle (≤ 2 196 voy./an)',
      badgeTone: 'silver',
    },
    {
      id: 'eclectique',
      title: 'L’éclectique',
      description: 'Effectuer au moins un trajet dans chaque région administrative de France métropolitaine.',
      icon: '🗺️',
      unlocked: hasAllRegions,
      progress: Math.min(1, matchedRegionsCount / requiredRegions.length),
      progressLabel: `${matchedRegionsCount} / ${requiredRegions.length} régions`,
      badgeTone: 'gold',
    },
    {
      id: 'enfant-du-monde',
      title: 'L’enfant du monde',
      description: 'Effectuer au moins un trajet international transfrontalier.',
      icon: '🌍',
      unlocked: hasInternational,
      progress: hasInternational ? 1 : 0,
      progressLabel: hasInternational ? 'Débloqué !' : '0 / 1 trajet',
      badgeTone: 'gold',
    },
  ];

  const unlockedCount = achievements.filter((a) => a.unlocked).length;

  return {
    achievements,
    unlockedCount,
    totalCount: achievements.length,
  };
}
