import type { Feature, FeatureCollection, LineString, Point } from 'geojson';

import {
  IDF_TRAIN_TYPES,
  NATIONAL_TRAIN_TYPES,
  type Network,
  type Position,
  type TrainType,
  type Trip,
} from '../core/models';

/** Pure data of the map: what is drawn, where to look, and how the base map is tinted. */

export type MapTheme = 'light' | 'dark';

/** South-west then north-east corner. */
export type Bounds = readonly [Position, Position];

export const FRANCE_BOUNDS: Bounds = [
  [-5.3, 41.2],
  [9.8, 51.2],
];

export const IDF_BOUNDS: Bounds = [
  [1.6, 48.3],
  [3.2, 49.1],
];

/** Where the map looks when a network is shown as a whole. */
export function networkBounds(network: Network): Bounds {
  return network === 'IDF' ? IDF_BOUNDS : FRANCE_BOUNDS;
}

/** The smallest box holding a path, or `null` for an empty one. */
export function pathBounds(path: readonly Position[]): Bounds | null {
  if (path.length === 0) return null;
  let west = Infinity;
  let south = Infinity;
  let east = -Infinity;
  let north = -Infinity;
  for (const [lon, lat] of path) {
    west = Math.min(west, lon);
    south = Math.min(south, lat);
    east = Math.max(east, lon);
    north = Math.max(north, lat);
  }
  return [
    [west, south],
    [east, north],
  ];
}

export interface JourneyProperties {
  readonly id: string;
  readonly color: string;
  readonly fromName: string;
  readonly toName: string;
  readonly trainType: TrainType;
  readonly distanceKm: number;
}

export interface StationProperties {
  readonly id: string;
  readonly name: string;
  readonly color: string;
}

export type JourneyCollection = FeatureCollection<LineString, JourneyProperties>;
export type StationCollection = FeatureCollection<Point, StationProperties>;
export type TrackCollection = FeatureCollection<LineString>;

export const EMPTY_TRACKS: TrackCollection = { type: 'FeatureCollection', features: [] };

/** A place a station can be found at, by its identifier. */
export interface StationLocation {
  readonly lon: number;
  readonly lat: number;
}

/** One line per journey, in the order given; a journey without a drawable path is left out. */
export function journeyCollection(
  trips: readonly Trip[],
  colorOf: (trip: Trip) => string,
): JourneyCollection {
  const features: Feature<LineString, JourneyProperties>[] = [];
  for (const trip of trips) {
    if (trip.path.length < 2) continue;
    features.push({
      type: 'Feature',
      properties: {
        id: trip.id,
        color: colorOf(trip),
        fromName: trip.fromName,
        toName: trip.toName,
        trainType: trip.trainType,
        distanceKm: trip.distanceKm,
      },
      geometry: { type: 'LineString', coordinates: trip.path.map(([lon, lat]) => [lon, lat]) },
    });
  }
  return { type: 'FeatureCollection', features };
}

/**
 * The stations journeys start or end at, each once.
 *
 * @remarks A station keeps the colour of the first journey that visits it. Its position is the one of the
 *     reference data, or the end of the path when the station is unknown.
 */
export function stationCollection(
  trips: readonly Trip[],
  locations: ReadonlyMap<string, StationLocation>,
  colorOf: (trip: Trip) => string,
): StationCollection {
  const stations = new Map<string, Feature<Point, StationProperties>>();
  for (const trip of trips) {
    const ends = [
      { id: trip.fromId, name: trip.fromName, end: trip.path[0] },
      { id: trip.toId, name: trip.toName, end: trip.path.at(-1) },
    ];
    for (const { id, name, end } of ends) {
      if (stations.has(id)) continue;
      const location = locations.get(id);
      const coordinates = location ? [location.lon, location.lat] : end ? [end[0], end[1]] : null;
      if (coordinates === null) continue;
      stations.set(id, {
        type: 'Feature',
        properties: { id, name, color: colorOf(trip) },
        geometry: { type: 'Point', coordinates },
      });
    }
  }
  return { type: 'FeatureCollection', features: [...stations.values()] };
}

/** The train types found among journeys, national ones first, in the order of the reference lists. */
export function legendTypes(trips: readonly Trip[]): TrainType[] {
  const present = new Set(trips.map((trip) => trip.trainType));
  return [...NATIONAL_TRAIN_TYPES, ...IDF_TRAIN_TYPES].filter((type) => present.has(type));
}

export function totalKm(trips: readonly Trip[]): number {
  return trips.reduce((sum, trip) => sum + trip.distanceKm, 0);
}

/** Where the base map tiles come from: the only tile server the host allows. */
export const BASEMAP_TILES =
  'https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0' +
  '&LAYER=GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2&STYLE=normal&TILEMATRIXSET=PM&FORMAT=image/png' +
  '&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}';

export const BASEMAP_ATTRIBUTION = 'IGN-F/Géoportail';

export type BasemapPaint = Readonly<
  Record<
    'raster-saturation' | 'raster-contrast' | 'raster-brightness-min' | 'raster-brightness-max',
    number
  >
>;

/** Tints the base map so that journeys stand out: pale and grey in the light theme, dim in the dark one. */
export function basemapPaint(theme: MapTheme): BasemapPaint {
  return theme === 'dark'
    ? {
        'raster-saturation': -0.9,
        'raster-contrast': 0.1,
        'raster-brightness-min': 0,
        'raster-brightness-max': 0.4,
      }
    : {
        'raster-saturation': -0.8,
        'raster-contrast': -0.15,
        'raster-brightness-min': 0.2,
        'raster-brightness-max': 1,
      };
}

/**
 * Colours of the map layers that are not journey data.
 *
 * @remarks Data, not theme tokens: the map is drawn by WebGL and cannot read a CSS variable, so the neutral
 *     tones of each theme are kept here.
 */
export interface MapPalette {
  readonly track: string;
  readonly trackStrong: string;
  readonly casing: string;
}

export function mapPalette(theme: MapTheme): MapPalette {
  return theme === 'dark'
    ? { track: '#8b94a0', trackStrong: '#c0c6cf', casing: '#ffffff' }
    : { track: '#7a828c', trackStrong: '#4b5563', casing: '#ffffff' };
}
