/** The thirteen regions of France, metropolitan and Corsica, as codes; their names are translation keys. */
export type RegionCode =
  | 'ARA'
  | 'BFC'
  | 'BRE'
  | 'CVL'
  | 'GES'
  | 'HDF'
  | 'IDF'
  | 'NOR'
  | 'NAQ'
  | 'OCC'
  | 'PDL'
  | 'PAC'
  | 'COR';

export interface Region {
  readonly code: RegionCode;
  /** Kilometres of railway network operated in the region, the reference of a coverage percentage. */
  readonly networkKm: number;
}

/** The regions with the length of their network, in code order. */
export const REGIONS: readonly Region[] = [
  { code: 'ARA', networkKm: 3300 },
  { code: 'BFC', networkKm: 2500 },
  { code: 'BRE', networkKm: 1200 },
  { code: 'CVL', networkKm: 2300 },
  { code: 'GES', networkKm: 3100 },
  { code: 'HDF', networkKm: 2700 },
  { code: 'IDF', networkKm: 2087 },
  { code: 'NOR', networkKm: 1800 },
  { code: 'NAQ', networkKm: 3200 },
  { code: 'OCC', networkKm: 2600 },
  { code: 'PDL', networkKm: 1700 },
  { code: 'PAC', networkKm: 1400 },
  { code: 'COR', networkKm: 183 },
];

/** The twelve metropolitan regions, without Corsica. */
export const METROPOLITAN_REGIONS: readonly Region[] = REGIONS.filter(
  (region) => region.code !== 'COR',
);

/** The network length of one region. */
export function regionByCode(code: RegionCode): Region {
  const region = REGIONS.find((candidate) => candidate.code === code);
  if (!region) throw new Error(`Unknown region ${code}`);
  return region;
}

const INTERNATIONAL_KEYWORDS = [
  'londres',
  'st-pancras',
  'saint-pancras',
  'bruxelles',
  'brussels',
  'bâle',
  'basel',
  'genève',
  'geneva',
  'cornavin',
  'turin',
  'torino',
  'milan',
  'milano',
  'barcelone',
  'barcelona',
  'lausanne',
  'zurich',
  'frankfurt',
  'stuttgart',
  'luxembourg',
  'suisse',
  'espagne',
  'belgique',
  'italie',
  'allemagne',
  'angleterre',
];

/** Whether a station sits outside France. */
export function isInternationalStation(name: string, stationId?: string): boolean {
  if (stationId?.startsWith('INT-')) return true;
  const normalized = name.toLowerCase();
  return INTERNATIONAL_KEYWORDS.some((keyword) => normalized.includes(keyword));
}

/** The region of a point of metropolitan France, from bounding boxes; falls back to Ile-de-France. */
export function regionOfPoint(lon: number, lat: number): RegionCode {
  if (lon < -1.1 && lat > 47.1 && lat < 49.0) return 'BRE';
  if (lon > 4.8 && lat > 47.4) return 'GES';
  if (lon >= 1.5 && lon <= 3.4 && lat >= 48.1 && lat <= 49.25) return 'IDF';
  if (lat >= 49.2) return 'HDF';
  if (lon <= 1.8 && lat >= 48.4 && lat <= 49.8) return 'NOR';
  if (lon < 0.2 && lat >= 46.5 && lat <= 48.5) return 'PDL';
  if (lon >= 0.2 && lon <= 3.2 && lat >= 46.4 && lat <= 48.9) return 'CVL';
  if (lon >= 2.8 && lon <= 7.2 && lat >= 46.3 && lat <= 48.3) return 'BFC';
  if (lon >= 3.8 && lat >= 44.2 && lat <= 46.5) return 'ARA';
  if (lon >= 4.5 && lat <= 44.5) return 'PAC';
  if (lon < 1.0 && lat <= 46.5) return 'NAQ';
  if (lon >= 0.0 && lon <= 5.0 && lat <= 45.0) return 'OCC';
  if (lon >= 8.5 && lat <= 43.1) return 'COR';
  return 'IDF';
}

const CITY_REGIONS: readonly (readonly [string[], RegionCode])[] = [
  [
    [
      'rennes',
      'brest',
      'quimper',
      'saint-malo',
      'vannes',
      'lorient',
      'saint-brieuc',
      'guingamp',
      'paimpol',
    ],
    'BRE',
  ],
  [['strasbourg', 'metz', 'nancy', 'reims', 'mulhouse', 'colmar', 'troyes', 'charleville'], 'GES'],
  [
    [
      'lille',
      'amiens',
      'calais',
      'dunkerque',
      'arras',
      'valenciennes',
      'beauvais',
      'saint-quentin',
    ],
    'HDF',
  ],
  [
    [
      'lyon',
      'grenoble',
      'saint-étienne',
      'clermont-ferrand',
      'annecy',
      'chambéry',
      'valence',
      'bourg-en-bresse',
    ],
    'ARA',
  ],
  [
    ['marseille', 'nice', 'toulon', 'aix-en-provence', 'avignon', 'cannes', 'antibes', 'arles'],
    'PAC',
  ],
  [
    [
      'bordeaux',
      'poitiers',
      'limoges',
      'la rochelle',
      'pau',
      'bayonne',
      'biarritz',
      'angoulême',
      'agen',
      'arcachon',
      'hendaye',
    ],
    'NAQ',
  ],
  [
    [
      'toulouse',
      'montpellier',
      'nîmes',
      'perpignan',
      'béziers',
      'narbonne',
      'carcassonne',
      'albi',
      'rodez',
      'cerbère',
      'tarbes',
      'lourdes',
    ],
    'OCC',
  ],
  [
    [
      'nantes',
      'angers',
      'le mans',
      'saint-nazaire',
      'la baule',
      'laval',
      'la roche-sur-yon',
      'les sables-d-olonne',
      'le croisic',
    ],
    'PDL',
  ],
  [
    [
      'rouen',
      'caen',
      'le havre',
      'cherbourg',
      'deauville',
      'trouville',
      'dieppe',
      'évreux',
      'lisieux',
    ],
    'NOR',
  ],
  [
    [
      'orléans',
      'tours',
      'bourges',
      'chartres',
      'blois',
      'châteauroux',
      'vierzon',
      'vendôme',
      'saint-pierre-des-corps',
    ],
    'CVL',
  ],
  [
    [
      'dijon',
      'besançon',
      'belfort',
      'chalon-sur-saône',
      'nevers',
      'auxerre',
      'mâcon',
      'montbéliard',
      'dole',
    ],
    'BFC',
  ],
  [
    [
      'paris',
      'versailles',
      'saint-denis',
      'cergy',
      'massy',
      'marne-la-vallée',
      'roissy',
      'nanterre',
      'créteil',
      'boulogne',
      'montreuil',
      'argenteuil',
      'saint-germain-en-laye',
    ],
    'IDF',
  ],
];

/**
 * The region of a station, from its name then its coordinates.
 *
 * @returns the region code, or `null` for a station outside France
 */
export function regionOfStation(
  name: string,
  lon?: number,
  lat?: number,
  stationId?: string,
): RegionCode | null {
  if (isInternationalStation(name, stationId)) return null;

  const normalized = name.toLowerCase();
  for (const [cities, code] of CITY_REGIONS) {
    if (cities.some((city) => normalized.includes(city))) return code;
  }

  if (lon !== undefined && lat !== undefined) return regionOfPoint(lon, lat);

  return 'IDF';
}
