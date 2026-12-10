export interface RegionDef {
  id: string;
  name: string;
  totalKm: number;
  color: string;
}

export const REGIONS_METRO: RegionDef[] = [
  { id: 'ARA', name: 'Auvergne-Rhône-Alpes', totalKm: 3300, color: '#0284c7' },
  { id: 'BFC', name: 'Bourgogne-Franche-Comté', totalKm: 2500, color: '#b45309' },
  { id: 'BRE', name: 'Bretagne', totalKm: 1200, color: '#059669' },
  { id: 'CVL', name: 'Centre-Val de Loire', totalKm: 2300, color: '#16a34a' },
  { id: 'GES', name: 'Grand Est', totalKm: 3100, color: '#3b82f6' },
  { id: 'HDF', name: 'Hauts-de-France', totalKm: 2700, color: '#6366f1' },
  { id: 'IDF', name: 'Île-de-France', totalKm: 2087, color: '#ec4899' },
  { id: 'NOR', name: 'Normandie', totalKm: 1800, color: '#8b5cf6' },
  { id: 'NAQ', name: 'Nouvelle-Aquitaine', totalKm: 3200, color: '#e11d48' },
  { id: 'OCC', name: 'Occitanie', totalKm: 2600, color: '#d97706' },
  { id: 'PDL', name: 'Pays de la Loire', totalKm: 1700, color: '#0d9488' },
  { id: 'PAC', name: 'Provence-Alpes-Côte d’Azur', totalKm: 1400, color: '#0284c7' },
];

export const TOTAL_NATIONAL_NETWORK_KM = 27080;

const DEPT_TO_REGION: Record<string, string> = {
  // Bretagne
  "COTES-D'ARMOR": 'Bretagne',
  'FINISTERE': 'Bretagne',
  'ILLE-ET-VILAINE': 'Bretagne',
  'MORBIHAN': 'Bretagne',

  // Grand Est
  'ARDENNES': 'Grand Est',
  'AUBE': 'Grand Est',
  'MARNE': 'Grand Est',
  'HAUTE-MARNE': 'Grand Est',
  'MEURTHE-ET-MOSELLE': 'Grand Est',
  'MEUSE': 'Grand Est',
  'MOSELLE': 'Grand Est',
  'BAS-RHIN': 'Grand Est',
  'HAUT-RHIN': 'Grand Est',
  'VOSGES': 'Grand Est',

  // Île-de-France
  'PARIS': 'Île-de-France',
  'SEINE-ET-MARNE': 'Île-de-France',
  'YVELINES': 'Île-de-France',
  'ESSONNE': 'Île-de-France',
  'HAUTS-DE-SEINE': 'Île-de-France',
  'SEINE-SAINT-DENIS': 'Île-de-France',
  'VAL-DE-MARNE': 'Île-de-France',
  "VAL-D'OISE": 'Île-de-France',

  // Auvergne-Rhône-Alpes
  'AIN': 'Auvergne-Rhône-Alpes',
  'ALLIER': 'Auvergne-Rhône-Alpes',
  'ARDECHE': 'Auvergne-Rhône-Alpes',
  'CANTAL': 'Auvergne-Rhône-Alpes',
  'DROME': 'Auvergne-Rhône-Alpes',
  'ISERE': 'Auvergne-Rhône-Alpes',
  'LOIRE': 'Auvergne-Rhône-Alpes',
  'HAUTE-LOIRE': 'Auvergne-Rhône-Alpes',
  'PUY-DE-DOME': 'Auvergne-Rhône-Alpes',
  'RHONE': 'Auvergne-Rhône-Alpes',
  'METROPOLE DE LYON': 'Auvergne-Rhône-Alpes',
  'SAVOIE': 'Auvergne-Rhône-Alpes',
  'HAUTE-SAVOIE': 'Auvergne-Rhône-Alpes',

  // Bourgogne-Franche-Comté
  "COTE-D'OR": 'Bourgogne-Franche-Comté',
  'DOUBS': 'Bourgogne-Franche-Comté',
  'JURA': 'Bourgogne-Franche-Comté',
  'NIEVRE': 'Bourgogne-Franche-Comté',
  'HAUTE-SAONE': 'Bourgogne-Franche-Comté',
  'SAONE-ET-LOIRE': 'Bourgogne-Franche-Comté',
  'YONNE': 'Bourgogne-Franche-Comté',
  'TERRITOIRE DE BELFORT': 'Bourgogne-Franche-Comté',

  // Centre-Val de Loire
  'CHER': 'Centre-Val de Loire',
  'EURE-ET-LOIR': 'Centre-Val de Loire',
  'INDRE': 'Centre-Val de Loire',
  'INDRE-ET-LOIRE': 'Centre-Val de Loire',
  'LOIR-ET-CHER': 'Centre-Val de Loire',
  'LOIRET': 'Centre-Val de Loire',

  // Hauts-de-France
  'AISNE': 'Hauts-de-France',
  'NORD': 'Hauts-de-France',
  'OISE': 'Hauts-de-France',
  'PAS-DE-CALAIS': 'Hauts-de-France',
  'SOMME': 'Hauts-de-France',

  // Normandie
  'CALVADOS': 'Normandie',
  'EURE': 'Normandie',
  'MANCHE': 'Normandie',
  'ORNE': 'Normandie',
  'SEINE-MARITIME': 'Normandie',

  // Nouvelle-Aquitaine
  'CHARENTE': 'Nouvelle-Aquitaine',
  'CHARENTE-MARITIME': 'Nouvelle-Aquitaine',
  'CORREZE': 'Nouvelle-Aquitaine',
  'CREUSE': 'Nouvelle-Aquitaine',
  'DORDOGNE': 'Nouvelle-Aquitaine',
  'GIRONDE': 'Nouvelle-Aquitaine',
  'LANDES': 'Nouvelle-Aquitaine',
  'LOT-ET-GARONNE': 'Nouvelle-Aquitaine',
  'PYRENEES-ATLANTIQUES': 'Nouvelle-Aquitaine',
  'DEUX-SEVRES': 'Nouvelle-Aquitaine',
  'VIENNE': 'Nouvelle-Aquitaine',
  'HAUTE-VIENNE': 'Nouvelle-Aquitaine',

  // Occitanie
  'ARIEGE': 'Occitanie',
  'AUDE': 'Occitanie',
  'AVEYRON': 'Occitanie',
  'GARD': 'Occitanie',
  'HAUTE-GARONNE': 'Occitanie',
  'GERS': 'Occitanie',
  'HERAULT': 'Occitanie',
  'LOT': 'Occitanie',
  'LOZERE': 'Occitanie',
  'HAUTES-PYRENEES': 'Occitanie',
  'PYRENEES-ORIENTALES': 'Occitanie',
  'TARN': 'Occitanie',
  'TARN-ET-GARONNE': 'Occitanie',

  // Pays de la Loire
  'LOIRE-ATLANTIQUE': 'Pays de la Loire',
  'MAINE-ET-LOIRE': 'Pays de la Loire',
  'MAYENNE': 'Pays de la Loire',
  'SARTHE': 'Pays de la Loire',
  'VENDEE': 'Pays de la Loire',

  // Provence-Alpes-Côte d'Azur
  'ALPES-DE-HAUTE-PROVENCE': 'Provence-Alpes-Côte d’Azur',
  'HAUTES-ALPES': 'Provence-Alpes-Côte d’Azur',
  'ALPES-MARITIMES': 'Provence-Alpes-Côte d’Azur',
  'BOUCHES-DU-RHONE': 'Provence-Alpes-Côte d’Azur',
  'VAR': 'Provence-Alpes-Côte d’Azur',
  'VAUCLUSE': 'Provence-Alpes-Côte d’Azur',

  // Corse
  'CORSE-DU-SUD': 'Corse',
  'HAUTE-CORSE': 'Corse',
};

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

export function isInternationalStation(name: string, stationId?: string): boolean {
  if (stationId?.startsWith('INT-')) return true;
  const n = name.toLowerCase();
  return INTERNATIONAL_KEYWORDS.some((kw) => n.includes(kw));
}

// Bounding box heuristic for metropolitan France regions when department is not specified
export function getRegionFromCoordinates(lon: number, lat: number): string {
  // Approximate polygon / bbox heuristics
  if (lon < -1.1 && lat > 47.1 && lat < 49.0) return 'Bretagne';
  if (lon > 4.8 && lat > 47.4) return 'Grand Est';
  if (lon >= 1.5 && lon <= 3.4 && lat >= 48.1 && lat <= 49.25) return 'Île-de-France';
  if (lat >= 49.2) return 'Hauts-de-France';
  if (lon <= 1.8 && lat >= 48.4 && lat <= 49.8) return 'Normandie';
  if (lon < 0.2 && lat >= 46.5 && lat <= 48.5) return 'Pays de la Loire';
  if (lon >= 0.2 && lon <= 3.2 && lat >= 46.4 && lat <= 48.9) return 'Centre-Val de Loire';
  if (lon >= 2.8 && lon <= 7.2 && lat >= 46.3 && lat <= 48.3) return 'Bourgogne-Franche-Comté';
  if (lon >= 3.8 && lat >= 44.2 && lat <= 46.5) return 'Auvergne-Rhône-Alpes';
  if (lon >= 4.5 && lat <= 44.5) return 'Provence-Alpes-Côte d’Azur';
  if (lon < 1.0 && lat <= 46.5) return 'Nouvelle-Aquitaine';
  if (lon >= 0.0 && lon <= 5.0 && lat <= 45.0) return 'Occitanie';
  if (lon >= 8.5 && lat <= 43.1) return 'Corse';
  return 'Île-de-France';
}

export function getStationRegion(name: string, lon?: number, lat?: number, commune?: string): string {
  if (isInternationalStation(name)) return 'International';

  // Check commune or department mapping if commune contains department clues
  const n = name.toLowerCase();

  // Known major cities to region direct shortcuts
  if (n.includes('rennes') || n.includes('brest') || n.includes('quimper') || n.includes('saint-malo') || n.includes('vannes') || n.includes('lorient') || n.includes('saint-brieuc') || n.includes('guingamp') || n.includes('paimpol')) {
    return 'Bretagne';
  }
  if (n.includes('strasbourg') || n.includes('metz') || n.includes('nancy') || n.includes('reims') || n.includes('mulhouse') || n.includes('colmar') || n.includes('troyes') || n.includes('charleville')) {
    return 'Grand Est';
  }
  if (n.includes('lille') || n.includes('amiens') || n.includes('calais') || n.includes('dunkerque') || n.includes('arras') || n.includes('valenciennes') || n.includes('beauvais') || n.includes('saint-quentin')) {
    return 'Hauts-de-France';
  }
  if (n.includes('lyon') || n.includes('grenoble') || n.includes('saint-étienne') || n.includes('clermont-ferrand') || n.includes('annecy') || n.includes('chambéry') || n.includes('valence') || n.includes('bourg-en-bresse')) {
    return 'Auvergne-Rhône-Alpes';
  }
  if (n.includes('marseille') || n.includes('nice') || n.includes('toulon') || n.includes('aix-en-provence') || n.includes('avignon') || n.includes('cannes') || n.includes('antibes') || n.includes('arles')) {
    return 'Provence-Alpes-Côte d’Azur';
  }
  if (n.includes('bordeaux') || n.includes('poitiers') || n.includes('limoges') || n.includes('la rochelle') || n.includes('pau') || n.includes('bayonne') || n.includes('biarritz') || n.includes('angoulême') || n.includes('agen') || n.includes('arcachon') || n.includes('hendaye')) {
    return 'Nouvelle-Aquitaine';
  }
  if (n.includes('toulouse') || n.includes('montpellier') || n.includes('nîmes') || n.includes('perpignan') || n.includes('béziers') || n.includes('narbonne') || n.includes('carcassonne') || n.includes('albi') || n.includes('rodez') || n.includes('cerbère') || n.includes('tarbes') || n.includes('lourdes')) {
    return 'Occitanie';
  }
  if (n.includes('nantes') || n.includes('angers') || n.includes('le mans') || n.includes('saint-nazaire') || n.includes('la baule') || n.includes('laval') || n.includes('la roche-sur-yon') || n.includes('les sables-d-olonne') || n.includes('le croisic')) {
    return 'Pays de la Loire';
  }
  if (n.includes('rouen') || n.includes('caen') || n.includes('le havre') || n.includes('cherbourg') || n.includes('deauville') || n.includes('trouville') || n.includes('dieppe') || n.includes('évreux') || n.includes('lisieux')) {
    return 'Normandie';
  }
  if (n.includes('orléans') || n.includes('tours') || n.includes('bourges') || n.includes('chartres') || n.includes('blois') || n.includes('châteauroux') || n.includes('vierzon') || n.includes('vendôme') || n.includes('saint-pierre-des-corps')) {
    return 'Centre-Val de Loire';
  }
  if (n.includes('dijon') || n.includes('besançon') || n.includes('belfort') || n.includes('chalon-sur-saône') || n.includes('nevers') || n.includes('auxerre') || n.includes('mâcon') || n.includes('montbéliard') || n.includes('dole')) {
    return 'Bourgogne-Franche-Comté';
  }
  if (n.includes('paris') || n.includes('versailles') || n.includes('saint-denis') || n.includes('cergy') || n.includes('massy') || n.includes('marne-la-vallée') || n.includes('roissy') || n.includes('nanterre') || n.includes('créteil') || n.includes('boulogne') || n.includes('montreuil') || n.includes('argenteuil') || n.includes('saint-germain-en-laye')) {
    return 'Île-de-France';
  }

  // Fallback on coordinates
  if (lon !== undefined && lat !== undefined) {
    return getRegionFromCoordinates(lon, lat);
  }

  return 'Île-de-France';
}
