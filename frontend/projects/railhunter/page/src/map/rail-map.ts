import { InjectionToken } from '@angular/core';
import type { FeatureCollection } from 'geojson';
import type {
  ExpressionSpecification,
  GeoJSONSource,
  Map as MapLibreMap,
  MapGeoJSONFeature,
  Popup,
  StyleSpecification,
} from 'maplibre-gl';

import {
  BASEMAP_ATTRIBUTION,
  BASEMAP_TILES,
  type BasemapPaint,
  EMPTY_TRACKS,
  type Bounds,
  type JourneyCollection,
  type MapPalette,
  type MapTheme,
  type StationCollection,
  type TrackCollection,
  basemapPaint,
  mapPalette,
} from './map-data';

/**
 * The only door to MapLibre: nothing else in the application imports `maplibre-gl`, and the library is fetched
 * the first time a map is created, so the other views never pay for it.
 */

export interface RailMapOptions {
  readonly container: HTMLElement;
  readonly theme: MapTheme;
  /** What the map looks at first. */
  readonly bounds: Bounds;
  /** A journey was clicked, or `null` when the click landed elsewhere. */
  readonly onSelect: (tripId: string | null) => void;
}

export interface FitOptions {
  /** `false` to jump, for the first view; the browser's reduced-motion preference also turns it off. */
  readonly animate: boolean;
  readonly maxZoom?: number;
}

/** What the page can ask of a map once it exists. */
export interface RailMapController {
  /** Replaces the tracks drawn under the journeys. */
  setTracks(tracks: TrackCollection): void;
  setJourneys(
    journeys: JourneyCollection,
    selected: JourneyCollection,
    stations: StationCollection,
  ): void;
  setTheme(theme: MapTheme): void;
  fitBounds(bounds: Bounds, options: FitOptions): void;
  destroy(): void;
}

/** Creates a map; rejects when the browser cannot draw one (no WebGL, library not served). */
export type RailMapFactory = (options: RailMapOptions) => Promise<RailMapController>;

/** Specs provide a fake of this factory: jsdom has no WebGL. */
export const RAIL_MAP = new InjectionToken<RailMapFactory>('RAIL_MAP', {
  providedIn: 'root',
  factory: () => createRailMap,
});

type MapLibre = typeof import('maplibre-gl');

const STYLESHEET_URL = '/maplibre/maplibre-gl.css';
const WORKER_URL = '/maplibre/maplibre-gl-worker.mjs';

const BASEMAP = 'basemap';
const TRACKS = 'tracks';
const JOURNEYS = 'journeys';
const SELECTED = 'selected';
const STATIONS = 'stations';

const STATION_LAYERS = [STATIONS];
const JOURNEY_LAYERS = ['selected-line', 'journeys-line'];

const FIT_PADDING = 40;
const HOVER_TOLERANCE = 5;
const CLICK_TOLERANCE = 9;

/**
 * Classes of the station name popup. The popup wrapper belongs to MapLibre and is white by default, so the
 * variants repaint it with the theme tokens and drop its tip and its shadow.
 */
const POPUP_CLASS = [
  '[&_.maplibregl-popup-content]:border',
  '[&_.maplibregl-popup-content]:border-border',
  '[&_.maplibregl-popup-content]:bg-surface',
  '[&_.maplibregl-popup-content]:px-2',
  '[&_.maplibregl-popup-content]:py-1',
  '[&_.maplibregl-popup-content]:rounded-none',
  '[&_.maplibregl-popup-content]:shadow-none',
  '[&_.maplibregl-popup-tip]:hidden',
].join(' ');

let library: Promise<MapLibre> | undefined;

/** Fetches MapLibre once, points it at the worker and the stylesheet the host serves. */
function loadMapLibre(): Promise<MapLibre> {
  if (library) return library;
  const loading = import('maplibre-gl').then((maplibre) => {
    maplibre.setWorkerUrl(
      new URL(`${WORKER_URL}?v=${maplibre.getVersion()}`, location.origin).href,
    );
    addStylesheet();
    return maplibre;
  });
  library = loading;
  loading.catch(() => {
    if (library === loading) library = undefined;
  });
  return loading;
}

function addStylesheet(): void {
  if (document.head.querySelector(`link[href="${STYLESHEET_URL}"]`)) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = STYLESHEET_URL;
  document.head.append(link);
}

function trackColor(palette: MapPalette): ExpressionSpecification {
  return ['coalesce', ['get', 'color'], palette.track];
}

function mutable(bounds: Bounds): [[number, number], [number, number]] {
  return [
    [bounds[0][0], bounds[0][1]],
    [bounds[1][0], bounds[1][1]],
  ];
}

function buildStyle(theme: MapTheme): StyleSpecification {
  const palette = mapPalette(theme);
  const empty: FeatureCollection = { type: 'FeatureCollection', features: [] };
  return {
    version: 8,
    sources: {
      [BASEMAP]: {
        type: 'raster',
        tiles: [BASEMAP_TILES],
        tileSize: 256,
        maxzoom: 18,
        attribution: BASEMAP_ATTRIBUTION,
      },
      [TRACKS]: { type: 'geojson', data: EMPTY_TRACKS },
      [JOURNEYS]: { type: 'geojson', data: empty },
      [SELECTED]: { type: 'geojson', data: empty },
      [STATIONS]: { type: 'geojson', data: empty },
    },
    layers: [
      { id: BASEMAP, type: 'raster', source: BASEMAP, paint: { ...basemapPaint(theme) } },
      {
        id: 'tracks-line',
        type: 'line',
        source: TRACKS,
        filter: ['!=', ['to-number', ['get', 'lgv'], 0], 1],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': trackColor(palette),
          'line-opacity': ['case', ['has', 'color'], 0.45, 0.8],
          'line-width': ['interpolate', ['linear'], ['zoom'], 4, 0.5, 8, 1, 12, 1.8],
        },
      },
      {
        id: 'tracks-lgv',
        type: 'line',
        source: TRACKS,
        filter: ['==', ['to-number', ['get', 'lgv'], 0], 1],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': palette.trackStrong,
          'line-opacity': 0.9,
          'line-width': ['interpolate', ['linear'], ['zoom'], 4, 0.8, 8, 1.5, 12, 2.6],
        },
      },
      {
        id: 'journeys-casing',
        type: 'line',
        source: JOURNEYS,
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': palette.casing,
          'line-width': ['interpolate', ['linear'], ['zoom'], 4, 3, 8, 4.2, 12, 6.4],
        },
      },
      {
        id: 'journeys-line',
        type: 'line',
        source: JOURNEYS,
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': ['get', 'color'],
          'line-width': ['interpolate', ['linear'], ['zoom'], 4, 1.6, 8, 2.4, 12, 4],
        },
      },
      {
        id: 'selected-casing',
        type: 'line',
        source: SELECTED,
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': palette.casing,
          'line-width': ['interpolate', ['linear'], ['zoom'], 4, 5.2, 8, 7, 12, 10],
        },
      },
      {
        id: 'selected-line',
        type: 'line',
        source: SELECTED,
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': ['get', 'color'],
          'line-width': ['interpolate', ['linear'], ['zoom'], 4, 3.2, 8, 4.8, 12, 7],
        },
      },
      {
        id: STATIONS,
        type: 'circle',
        source: STATIONS,
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 4, 2.5, 9, 3.8, 12, 5.5],
          'circle-color': palette.casing,
          'circle-stroke-color': ['get', 'color'],
          'circle-stroke-width': 2,
        },
      },
    ],
  };
}

/** Creates the map, resolves once its style is ready. */
export async function createRailMap(options: RailMapOptions): Promise<RailMapController> {
  const maplibre = await loadMapLibre();
  const map = new maplibre.Map({
    container: options.container,
    style: buildStyle(options.theme),
    bounds: mutable(options.bounds),
    fitBoundsOptions: { padding: FIT_PADDING },
    minZoom: 3,
    maxZoom: 16,
    attributionControl: { compact: true },
  });
  try {
    map.dragRotate.disable();
    map.touchZoomRotate.disableRotation();
    map.keyboard.disableRotation();
    map.addControl(new maplibre.NavigationControl({ showCompass: false }), 'top-right');
    // Not `load`, which waits for every tile: a single slow one would hide the whole map.
    await new Promise<void>((resolve) => map.once('style.load', () => resolve()));
  } catch (error) {
    map.remove();
    throw error;
  }
  return new MapLibreController(maplibre, map, options);
}

class MapLibreController implements RailMapController {
  private readonly popup: Popup;
  private shownStation: string | null = null;
  private readonly resizeObserver: ResizeObserver | null;

  constructor(
    maplibre: MapLibre,
    private readonly map: MapLibreMap,
    private readonly options: RailMapOptions,
  ) {
    this.popup = new maplibre.Popup({
      closeButton: false,
      closeOnClick: false,
      offset: 10,
      maxWidth: '240px',
      className: POPUP_CLASS,
    });
    map.on('mousemove', (event) => {
      const station = this.query(event.point, STATION_LAYERS, HOVER_TOLERANCE);
      const overJourney = !station && this.query(event.point, JOURNEY_LAYERS, HOVER_TOLERANCE);
      map.getCanvas().style.cursor = station || overJourney ? 'pointer' : '';
      if (station) this.showName(station);
      else this.hideName();
    });
    map.on('mouseout', () => {
      map.getCanvas().style.cursor = '';
      this.hideName();
    });
    map.on('click', (event) => {
      const station = this.query(event.point, STATION_LAYERS, CLICK_TOLERANCE);
      if (station) {
        this.showName(station);
        return;
      }
      this.hideName();
      const journey = this.query(event.point, JOURNEY_LAYERS, CLICK_TOLERANCE);
      const id: unknown = journey?.properties['id'];
      options.onSelect(typeof id === 'string' ? id : null);
    });
    this.resizeObserver =
      typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => map.resize());
    this.resizeObserver?.observe(options.container);
  }

  setTracks(tracks: TrackCollection): void {
    this.map.getSource<GeoJSONSource>(TRACKS)?.setData(tracks);
  }

  setJourneys(
    journeys: JourneyCollection,
    selected: JourneyCollection,
    stations: StationCollection,
  ): void {
    this.map.getSource<GeoJSONSource>(JOURNEYS)?.setData(journeys);
    this.map.getSource<GeoJSONSource>(SELECTED)?.setData(selected);
    this.map.getSource<GeoJSONSource>(STATIONS)?.setData(stations);
  }

  setTheme(theme: MapTheme): void {
    const palette = mapPalette(theme);
    const paint = basemapPaint(theme);
    for (const property of Object.keys(paint) as (keyof BasemapPaint)[]) {
      this.map.setPaintProperty(BASEMAP, property, paint[property]);
    }
    this.map.setPaintProperty('tracks-line', 'line-color', trackColor(palette));
    this.map.setPaintProperty('tracks-lgv', 'line-color', palette.trackStrong);
  }

  fitBounds(bounds: Bounds, fit: FitOptions): void {
    this.map.fitBounds(mutable(bounds), {
      padding: FIT_PADDING,
      // MapLibre computes an invalid position from an explicit `undefined`.
      ...(fit.maxZoom === undefined ? {} : { maxZoom: fit.maxZoom }),
      duration: fit.animate ? 800 : 0,
    });
  }

  destroy(): void {
    this.resizeObserver?.disconnect();
    this.hideName();
    this.map.remove();
  }

  /** The topmost feature of the layers within a few pixels of the point: fingers are not precise. */
  private query(
    point: { readonly x: number; readonly y: number },
    layers: readonly string[],
    tolerance: number,
  ): MapGeoJSONFeature | undefined {
    const box: [[number, number], [number, number]] = [
      [point.x - tolerance, point.y - tolerance],
      [point.x + tolerance, point.y + tolerance],
    ];
    return this.map.queryRenderedFeatures(box, { layers: [...layers] })[0];
  }

  /** Shows the name of a station next to it; the text is set as text, never as markup. */
  private showName(station: MapGeoJSONFeature): void {
    const name: unknown = station.properties['name'];
    if (typeof name !== 'string' || station.geometry.type !== 'Point') return;
    if (this.shownStation === name) return;
    this.shownStation = name;
    const [lon, lat] = station.geometry.coordinates;
    const label = document.createElement('div');
    label.className = 'text-xs text-content';
    label.textContent = name;
    this.popup.setLngLat([lon, lat]).setDOMContent(label).addTo(this.map);
  }

  private hideName(): void {
    this.shownStation = null;
    this.popup.remove();
  }
}
