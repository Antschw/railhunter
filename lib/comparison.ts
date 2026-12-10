import type { NetworkScope, Trip } from './types';
import { IDF_MODES, TOTAL_IDF_KM, TOTAL_NATIONAL_KM } from './types';
import { computeUniqueNetworkKm } from './trips';
import { getRegionFromCoordinates, getStationRegion, REGIONS_METRO } from './regions';
import type { NetworkComparison } from './leaderboard-types';

function distMeters(a: [number, number], b: [number, number]): number {
  const R = 6371000;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b[1] - a[1]);
  const dLon = rad(b[0] - a[0]);
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

export function isIdfTrip(t: Trip): boolean {
  return (
    t.network === 'idf' ||
    t.trainType === 'Île-de-France' ||
    (IDF_MODES as string[]).includes(t.trainType)
  );
}

export function filterTripsByScope(trips: Trip[], scope: NetworkScope): Trip[] {
  return trips.filter((t) => (scope === 'idf' ? isIdfTrip(t) : !isIdfTrip(t)));
}

export function getVisitedIdfLines(trips: Trip[]): Set<string> {
  const lines = new Set<string>();
  for (const t of trips) {
    if (!isIdfTrip(t)) continue;
    const label = (t.lineName || t.trainType || '').trim();
    if (label) lines.add(label);
  }
  return lines;
}

export function getVisitedRegions(trips: Trip[]): Set<string> {
  const visited = new Set<string>();
  for (const t of trips) {
    const fromR = getStationRegion(t.fromName, t.path?.[0]?.[0], t.path?.[0]?.[1]);
    const toR = getStationRegion(t.toName, t.path?.[t.path.length - 1]?.[0], t.path?.[t.path.length - 1]?.[1]);
    if (fromR && fromR !== 'International') visited.add(fromR);
    if (toR && toR !== 'International') visited.add(toR);
    if (t.path && Array.isArray(t.path)) {
      for (const pt of t.path) {
        const r = getRegionFromCoordinates(pt[0], pt[1]);
        if (r && r !== 'International') visited.add(r);
      }
    }
  }
  return visited;
}

export function compareNetworks(
  user: { id: string; name: string },
  userTrips: Trip[],
  rival: { id: string; name: string },
  rivalTrips: Trip[],
  scope: NetworkScope = 'national',
): NetworkComparison {
  const stepMeters = scope === 'idf' ? 100 : 300;
  const GRID = scope === 'idf' ? 0.001 : 0.003;
  const totalNetworkKm = scope === 'idf' ? TOTAL_IDF_KM : TOTAL_NATIONAL_KM;

  const scopedUserTrips = filterTripsByScope(userTrips, scope);
  const scopedRivalTrips = filterTripsByScope(rivalTrips, scope);

  const userSegments = new Set<string>();
  const rivalSegments = new Set<string>();

  for (const t of scopedUserTrips) {
    const pts = t.path;
    if (!pts || pts.length < 2) continue;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1];
      const b = pts[i];
      const segLen = distMeters(a, b);
      if (segLen <= 0) continue;
      const steps = Math.max(1, Math.ceil(segLen / stepMeters));
      for (let s = 0; s < steps; s++) {
        const tMid = (s + 0.5) / steps;
        const lonM = a[0] + (b[0] - a[0]) * tMid;
        const latM = a[1] + (b[1] - a[1]) * tMid;
        userSegments.add(`${Math.round(lonM / GRID)},${Math.round(latM / GRID)}`);
      }
    }
  }

  for (const t of scopedRivalTrips) {
    const pts = t.path;
    if (!pts || pts.length < 2) continue;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1];
      const b = pts[i];
      const segLen = distMeters(a, b);
      if (segLen <= 0) continue;
      const steps = Math.max(1, Math.ceil(segLen / stepMeters));
      for (let s = 0; s < steps; s++) {
        const tMid = (s + 0.5) / steps;
        const lonM = a[0] + (b[0] - a[0]) * tMid;
        const latM = a[1] + (b[1] - a[1]) * tMid;
        rivalSegments.add(`${Math.round(lonM / GRID)},${Math.round(latM / GRID)}`);
      }
    }
  }

  let commonMeters = 0;
  const commonSeen = new Set<string>();
  for (const t of scopedUserTrips) {
    const pts = t.path;
    if (!pts || pts.length < 2) continue;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1];
      const b = pts[i];
      const segLen = distMeters(a, b);
      if (segLen <= 0) continue;
      const steps = Math.max(1, Math.ceil(segLen / stepMeters));
      const stepDist = segLen / steps;
      for (let s = 0; s < steps; s++) {
        const tMid = (s + 0.5) / steps;
        const lonM = a[0] + (b[0] - a[0]) * tMid;
        const latM = a[1] + (b[1] - a[1]) * tMid;
        const key = `${Math.round(lonM / GRID)},${Math.round(latM / GRID)}`;
        if (rivalSegments.has(key) && !commonSeen.has(key)) {
          commonSeen.add(key);
          commonMeters += stepDist;
        }
      }
    }
  }

  const userUniqueKm = computeUniqueNetworkKm(scopedUserTrips, stepMeters);
  const rivalUniqueKm = computeUniqueNetworkKm(scopedRivalTrips, stepMeters);
  const commonKm = Math.round(commonMeters / 100) / 10;

  const userExclusiveKm = Math.max(0, Math.round((userUniqueKm - commonKm) * 10) / 10);
  const rivalExclusiveKm = Math.max(0, Math.round((rivalUniqueKm - commonKm) * 10) / 10);

  const minUnique = Math.min(userUniqueKm, rivalUniqueKm);
  const overlapPercent = minUnique > 0 ? Math.min(100, Math.round((commonKm / minUnique) * 1000) / 10) : 0;

  const userRegions = getVisitedRegions(scopedUserTrips);
  const rivalRegions = getVisitedRegions(scopedRivalTrips);

  const commonRegions: string[] = [];
  const userOnlyRegions: string[] = [];
  const rivalOnlyRegions: string[] = [];

  for (const reg of REGIONS_METRO) {
    const hasU = userRegions.has(reg.name);
    const hasR = rivalRegions.has(reg.name);
    if (hasU && hasR) commonRegions.push(reg.name);
    else if (hasU) userOnlyRegions.push(reg.name);
    else if (hasR) rivalOnlyRegions.push(reg.name);
  }

  const userLines = getVisitedIdfLines(scopedUserTrips);
  const rivalLines = getVisitedIdfLines(scopedRivalTrips);
  const allIdfLines = new Set([...userLines, ...rivalLines]);
  const commonLines: string[] = [];
  const userOnlyLines: string[] = [];
  const rivalOnlyLines: string[] = [];

  for (const line of Array.from(allIdfLines).sort()) {
    const hasU = userLines.has(line);
    const hasR = rivalLines.has(line);
    if (hasU && hasR) commonLines.push(line);
    else if (hasU) userOnlyLines.push(line);
    else if (hasR) rivalOnlyLines.push(line);
  }

  const userTotalKm = Math.round(scopedUserTrips.reduce((s, t) => s + t.distanceKm, 0));
  const rivalTotalKm = Math.round(scopedRivalTrips.reduce((s, t) => s + t.distanceKm, 0));

  return {
    scope,
    user: {
      id: user.id,
      name: user.name,
      uniqueKm: userUniqueKm,
      totalKm: userTotalKm,
      tripsCount: scopedUserTrips.length,
      networkPercent: Math.min(100, Math.round((userUniqueKm / totalNetworkKm) * 1000) / 10),
      regionsCount: userRegions.size,
      linesCount: userLines.size,
    },
    rival: {
      id: rival.id,
      name: rival.name,
      uniqueKm: rivalUniqueKm,
      totalKm: rivalTotalKm,
      tripsCount: scopedRivalTrips.length,
      networkPercent: Math.min(100, Math.round((rivalUniqueKm / totalNetworkKm) * 1000) / 10),
      regionsCount: rivalRegions.size,
      linesCount: rivalLines.size,
    },
    commonKm,
    userExclusiveKm,
    rivalExclusiveKm,
    overlapPercent,
    commonRegions,
    userOnlyRegions,
    rivalOnlyRegions,
    commonLines,
    userOnlyLines,
    rivalOnlyLines,
  };
}

export interface ComparisonGeoJSON {
  common: GeoJSON.FeatureCollection<GeoJSON.LineString>;
  userOnly: GeoJSON.FeatureCollection<GeoJSON.LineString>;
  rivalOnly: GeoJSON.FeatureCollection<GeoJSON.LineString>;
}

export function buildComparisonGeoJSON(
  userTrips: Trip[],
  rivalTrips: Trip[],
  scope: NetworkScope = 'national',
): ComparisonGeoJSON {
  const stepMeters = scope === 'idf' ? 100 : 300;
  const GRID = scope === 'idf' ? 0.001 : 0.003;

  const scopedUserTrips = filterTripsByScope(userTrips, scope);
  const scopedRivalTrips = filterTripsByScope(rivalTrips, scope);

  const rivalGrid = new Set<string>();
  for (const t of scopedRivalTrips) {
    const pts = t.path;
    if (!pts || pts.length < 2) continue;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1];
      const b = pts[i];
      const segLen = distMeters(a, b);
      if (segLen <= 0) continue;
      const steps = Math.max(1, Math.ceil(segLen / stepMeters));
      for (let s = 0; s < steps; s++) {
        const tMid = (s + 0.5) / steps;
        const lonM = a[0] + (b[0] - a[0]) * tMid;
        const latM = a[1] + (b[1] - a[1]) * tMid;
        rivalGrid.add(`${Math.round(lonM / GRID)},${Math.round(latM / GRID)}`);
      }
    }
  }

  const userGrid = new Set<string>();
  for (const t of scopedUserTrips) {
    const pts = t.path;
    if (!pts || pts.length < 2) continue;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1];
      const b = pts[i];
      const segLen = distMeters(a, b);
      if (segLen <= 0) continue;
      const steps = Math.max(1, Math.ceil(segLen / stepMeters));
      for (let s = 0; s < steps; s++) {
        const tMid = (s + 0.5) / steps;
        const lonM = a[0] + (b[0] - a[0]) * tMid;
        const latM = a[1] + (b[1] - a[1]) * tMid;
        userGrid.add(`${Math.round(lonM / GRID)},${Math.round(latM / GRID)}`);
      }
    }
  }

  const commonLines: [number, number][][] = [];
  const userOnlyLines: [number, number][][] = [];
  const rivalOnlyLines: [number, number][][] = [];

  for (const t of scopedUserTrips) {
    const pts = t.path;
    if (!pts || pts.length < 2) continue;

    let currentType: 'common' | 'userOnly' | null = null;
    let currentPoly: [number, number][] = [];

    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1];
      const b = pts[i];
      const lonMid = (a[0] + b[0]) / 2;
      const latMid = (a[1] + b[1]) / 2;
      const key = `${Math.round(lonMid / GRID)},${Math.round(latMid / GRID)}`;
      const isCommon = rivalGrid.has(key);
      const segType = isCommon ? 'common' : 'userOnly';

      if (segType !== currentType) {
        if (currentPoly.length >= 2) {
          if (currentType === 'common') commonLines.push(currentPoly);
          else userOnlyLines.push(currentPoly);
        }
        currentType = segType;
        currentPoly = [a, b];
      } else {
        currentPoly.push(b);
      }
    }

    if (currentPoly.length >= 2) {
      if (currentType === 'common') commonLines.push(currentPoly);
      else userOnlyLines.push(currentPoly);
    }
  }

  for (const t of scopedRivalTrips) {
    const pts = t.path;
    if (!pts || pts.length < 2) continue;

    let currentPoly: [number, number][] = [];

    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1];
      const b = pts[i];
      const lonMid = (a[0] + b[0]) / 2;
      const latMid = (a[1] + b[1]) / 2;
      const key = `${Math.round(lonMid / GRID)},${Math.round(latMid / GRID)}`;
      const isCommon = userGrid.has(key);

      if (!isCommon) {
        if (currentPoly.length === 0) currentPoly.push(a);
        currentPoly.push(b);
      } else {
        if (currentPoly.length >= 2) {
          rivalOnlyLines.push(currentPoly);
        }
        currentPoly = [];
      }
    }

    if (currentPoly.length >= 2) {
      rivalOnlyLines.push(currentPoly);
    }
  }

  return {
    common: {
      type: 'FeatureCollection',
      features: commonLines.map((line, idx) => ({
        type: 'Feature',
        id: `common-${idx}`,
        properties: { type: 'common', title: 'Ligne commune empruntée par vous deux' },
        geometry: { type: 'LineString', coordinates: line },
      })),
    },
    userOnly: {
      type: 'FeatureCollection',
      features: userOnlyLines.map((line, idx) => ({
        type: 'Feature',
        id: `user-${idx}`,
        properties: { type: 'userOnly', title: 'Votre ligne exclusive' },
        geometry: { type: 'LineString', coordinates: line },
      })),
    },
    rivalOnly: {
      type: 'FeatureCollection',
      features: rivalOnlyLines.map((line, idx) => ({
        type: 'Feature',
        id: `rival-${idx}`,
        properties: { type: 'rivalOnly', title: 'Ligne exclusive de votre rival' },
        geometry: { type: 'LineString', coordinates: line },
      })),
    },
  };
}
