'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AttributionControl,
  Map as MapLibreMap,
  NavigationControl,
  Popup,
  ScaleControl,
  setWorkerUrl,
  type GeoJSONSource,
  type LayerSpecification,
  type MapLayerMouseEvent,
} from 'maplibre-gl';
import { Loader2 } from 'lucide-react';
import type { Feature, FeatureCollection, Point } from 'geojson';
import type { NetworkScope, Trip } from '@/lib/types';
import { TRAIN_COLORS } from '@/lib/types';
import { getIdfLine } from '@/lib/idf-catalog';
import { formatKm } from '@/lib/stations';
import { MAP_STYLE } from '@/lib/map-style';

export interface MapStationItem {
  id: string;
  name: string;
  lon: number;
  lat: number;
  ridership?: number;
  color?: string;
}

interface RailMapProps {
  scope: NetworkScope;
  trips: Trip[];
  stations: MapStationItem[];
  selectedTripId: string | null;
  focus: { id: string; token: number } | null;
  resetToken: number;
  onSelectTrip: (id: string | null) => void;
}

const FRANCE_BOUNDS: [[number, number], [number, number]] = [
  [-5.3, 41.2],
  [9.8, 51.2],
];

const IDF_BOUNDS: [[number, number], [number, number]] = [
  [1.65, 48.28],
  [3.15, 49.15],
];

setWorkerUrl('/maplibre/maplibre-gl-worker.mjs');

function addLayer(map: MapLibreMap, layer: LayerSpecification) {
  if (!map.getLayer(layer.id)) map.addLayer(layer);
}

function getNetworkLinePaint(scope: NetworkScope) {
  if (scope === 'idf') {
    return {
      color: '#cbd5e1',
      width: ['interpolate', ['linear'], ['zoom'], 5, 0.9, 8, 1.6, 12, 2.6],
    };
  }

  return {
    color: '#b7c3d4',
    width: ['interpolate', ['linear'], ['zoom'], 5, 1.0, 8, 1.8, 12, 3.0],
  };
}

function getNetworkCasingPaint(scope: NetworkScope) {
  if (scope === 'idf') {
    return {
      color: '#ffffff',
      opacity: 0.8,
      width: ['interpolate', ['linear'], ['zoom'], 5, 1.8, 8, 2.8, 12, 4.4],
    };
  }

  return {
    color: '#ffffff',
    opacity: 0.85,
    width: ['interpolate', ['linear'], ['zoom'], 5, 2.2, 8, 3.2, 12, 5.5],
  };
}

function tripFeature(trip: Trip): Feature {
  const idfLine = trip.lineName ? getIdfLine(trip.lineName) : undefined;
  const color = idfLine ? idfLine.color : (TRAIN_COLORS[trip.trainType] ?? TRAIN_COLORS.Autre);
  return {
    type: 'Feature',
    id: trip.id,
    properties: {
      id: trip.id,
      fromName: trip.fromName,
      toName: trip.toName,
      trainType: trip.lineName || trip.trainType,
      color,
      distanceKm: trip.distanceKm,
      date: trip.date,
    },
    geometry: { type: 'LineString', coordinates: trip.path },
  };
}

/**
 * Deduplicates railway segments across all trips so each physical section of track
 * is drawn exactly once. This guarantees that lines never get thicker when travelled
 * multiple times and always keep a strictly uniform, clean width across the entire map.
 */
function buildDeduplicatedTripsFeatures(trips: Trip[]): Feature[] {
  const seenSegments = new Set<string>();
  const features: Feature[] = [];

  for (const trip of trips) {
    const pts = trip.path;
    if (!pts || pts.length < 2) continue;

    const idfLine = trip.lineName ? getIdfLine(trip.lineName) : undefined;
    const color = idfLine ? idfLine.color : (TRAIN_COLORS[trip.trainType] ?? TRAIN_COLORS.Autre);

    let currentPoly: [number, number][] = [];

    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1];
      const b = pts[i];
      const p1 = `${a[0].toFixed(4)},${a[1].toFixed(4)}`;
      const p2 = `${b[0].toFixed(4)},${b[1].toFixed(4)}`;
      const key = p1 < p2 ? `${p1}_${p2}` : `${p2}_${p1}`;

      if (!seenSegments.has(key)) {
        seenSegments.add(key);
        if (currentPoly.length === 0) currentPoly.push(a);
        currentPoly.push(b);
      } else {
        if (currentPoly.length >= 2) {
          features.push({
            type: 'Feature',
            id: `${trip.id}-${features.length}`,
            properties: {
              id: trip.id,
              fromName: trip.fromName,
              toName: trip.toName,
              trainType: trip.lineName || trip.trainType,
              color,
              distanceKm: trip.distanceKm,
              date: trip.date,
            },
            geometry: { type: 'LineString', coordinates: currentPoly },
          });
        }
        currentPoly = [];
      }
    }

    if (currentPoly.length >= 2) {
      features.push({
        type: 'Feature',
        id: `${trip.id}-${features.length}`,
        properties: {
          id: trip.id,
          fromName: trip.fromName,
          toName: trip.toName,
          trainType: trip.lineName || trip.trainType,
          color,
          distanceKm: trip.distanceKm,
          date: trip.date,
        },
        geometry: { type: 'LineString', coordinates: currentPoly },
      });
    }
  }

  return features;
}

const EMPTY: FeatureCollection = { type: 'FeatureCollection', features: [] };

function pathBounds(path: [number, number][]): [[number, number], [number, number]] {
  let minLon = Infinity;
  let minLat = Infinity;
  let maxLon = -Infinity;
  let maxLat = -Infinity;
  for (const [lon, lat] of path) {
    if (lon < minLon) minLon = lon;
    if (lat < minLat) minLat = lat;
    if (lon > maxLon) maxLon = lon;
    if (lat > maxLat) maxLat = lat;
  }
  return [
    [minLon, minLat],
    [maxLon, maxLat],
  ];
}

export function RailMap({
  scope,
  trips,
  stations,
  selectedTripId,
  focus,
  resetToken,
  onSelectTrip,
}: RailMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const popupRef = useRef<Popup | null>(null);
  const [loaded, setLoaded] = useState(false);
  const onSelectRef = useRef(onSelectTrip);
  onSelectRef.current = onSelectTrip;

  const stationById = useMemo(() => new Map(stations.map((s) => [s.id, s])), [stations]);

  const visitedStationIds = useMemo(() => {
    const set = new Set<string>();
    for (const t of trips) {
      if (t.fromId) set.add(t.fromId);
      if (t.toId) set.add(t.toId);
    }
    return set;
  }, [trips]);

  const tripsData = useMemo<FeatureCollection>(
    () => ({ type: 'FeatureCollection', features: buildDeduplicatedTripsFeatures(trips) }),
    [trips],
  );

  // Collect departure and arrival stations for all travelled trips
  const tripEndpointsData = useMemo<FeatureCollection<Point>>(() => {
    const endpointsMap = new Map<string, Feature<Point>>();

    for (const trip of trips) {
      const idfLine = trip.lineName ? getIdfLine(trip.lineName) : undefined;
      const color = idfLine ? idfLine.color : (TRAIN_COLORS[trip.trainType] ?? TRAIN_COLORS.Autre);
      const fromStation = stationById.get(trip.fromId);
      const toStation = stationById.get(trip.toId);
      const first = trip.path[0];
      const last = trip.path[trip.path.length - 1];

      if (first) {
        const coord: [number, number] = fromStation ? [fromStation.lon, fromStation.lat] : first;
        const key = `${coord[0].toFixed(4)},${coord[1].toFixed(4)}`;
        if (!endpointsMap.has(key)) {
          endpointsMap.set(key, {
            type: 'Feature',
            id: `endpoint-from-${trip.id}`,
            properties: { name: trip.fromName, color },
            geometry: { type: 'Point', coordinates: coord },
          });
        }
      }

      if (last) {
        const coord: [number, number] = toStation ? [toStation.lon, toStation.lat] : last;
        const key = `${coord[0].toFixed(4)},${coord[1].toFixed(4)}`;
        if (!endpointsMap.has(key)) {
          endpointsMap.set(key, {
            type: 'Feature',
            id: `endpoint-to-${trip.id}`,
            properties: { name: trip.toName, color },
            geometry: { type: 'Point', coordinates: coord },
          });
        }
      }
    }

    return { type: 'FeatureCollection', features: Array.from(endpointsMap.values()) };
  }, [trips, stationById]);

  const stationsData = useMemo<FeatureCollection<Point>>(() => {
    return {
      type: 'FeatureCollection',
      features: stations.map((s) => {
        let color = s.color;
        if (scope === 'idf') {
          const wasVisited = visitedStationIds.has(s.id);
          if (!wasVisited) {
            color = '#94a3b8';
          }
        }
        return {
          type: 'Feature',
          id: s.id,
          properties: { id: s.id, name: s.name, ridership: s.ridership, color },
          geometry: { type: 'Point', coordinates: [s.lon, s.lat] },
        };
      }),
    };
  }, [stations, scope, visitedStationIds]);

  const selectedTrip = useMemo(
    () => trips.find((t) => t.id === selectedTripId) ?? null,
    [trips, selectedTripId],
  );

  const selectedData = useMemo<FeatureCollection>(
    () => (selectedTrip ? { type: 'FeatureCollection', features: [tripFeature(selectedTrip)] } : EMPTY),
    [selectedTrip],
  );

  const endpointsData = useMemo<FeatureCollection<Point>>(() => {
    if (!selectedTrip) return { type: 'FeatureCollection', features: [] };
    const idfLine = selectedTrip.lineName ? getIdfLine(selectedTrip.lineName) : undefined;
    const color = idfLine ? idfLine.color : (TRAIN_COLORS[selectedTrip.trainType] ?? TRAIN_COLORS.Autre);
    const fromStation = stationById.get(selectedTrip.fromId);
    const toStation = stationById.get(selectedTrip.toId);
    const first = selectedTrip.path[0];
    const last = selectedTrip.path[selectedTrip.path.length - 1];
    const points: Feature<Point>[] = [];

    if (first) {
      points.push({
        type: 'Feature',
        properties: { name: selectedTrip.fromName, color },
        geometry: { type: 'Point', coordinates: fromStation ? [fromStation.lon, fromStation.lat] : first },
      });
    }
    if (last) {
      points.push({
        type: 'Feature',
        properties: { name: selectedTrip.toName, color },
        geometry: { type: 'Point', coordinates: toStation ? [toStation.lon, toStation.lat] : last },
      });
    }
    return { type: 'FeatureCollection', features: points };
  }, [selectedTrip, stationById]);

  // Create the map once
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const initialBounds = scope === 'idf' ? IDF_BOUNDS : FRANCE_BOUNDS;

    const map = new MapLibreMap({
      container,
      style: MAP_STYLE as any,
      center: scope === 'idf' ? [2.35, 48.85] : [2.4, 46.55],
      zoom: scope === 'idf' ? 10.5 : 5.1,
      minZoom: 3.5,
      maxZoom: 15,
      attributionControl: false,
    });

    mapRef.current = map;
    if (process.env.NODE_ENV !== 'production') {
      (window as unknown as { __railhunterMap?: MapLibreMap }).__railhunterMap = map;
    }
    map.dragRotate.disable();
    map.touchZoomRotate.disableRotation();
    map.keyboard.disableRotation();
    map.addControl(new NavigationControl({ showCompass: false }), 'top-right');
    map.addControl(new ScaleControl({ maxWidth: 90, unit: 'metric' }), 'bottom-right');
    map.addControl(
      new AttributionControl({ compact: true, customAttribution: 'OpenFreeMap · OpenStreetMap' }),
      'bottom-right',
    );

    const resizeObserver = new ResizeObserver(() => map.resize());
    resizeObserver.observe(container);

    map.on('load', () => {
      const netUrl = scope === 'idf' ? '/data/network-idf.geojson?v=20261123-v5' : '/data/network.geojson?v=20261123-v5';
      map.addSource('network', { type: 'geojson', data: netUrl });
      map.addSource('trips', { type: 'geojson', data: tripsData });
      map.addSource('trip-endpoints', { type: 'geojson', data: EMPTY });
      map.addSource('selected', { type: 'geojson', data: EMPTY });
      map.addSource('stations', { type: 'geojson', data: EMPTY });
      map.addSource('selected-stations', { type: 'geojson', data: EMPTY });

      const initLinePaint = getNetworkLinePaint(scope);
      const initCasingPaint = getNetworkCasingPaint(scope);

      // Background network line
      addLayer(map, {
        id: 'network-casing',
        type: 'line',
        source: 'network',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': initCasingPaint.color,
          'line-opacity': initCasingPaint.opacity,
          'line-width': initCasingPaint.width as any,
        },
      });
      addLayer(map, {
        id: 'network-line',
        type: 'line',
        source: 'network',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': initLinePaint.color as any,
          'line-width': initLinePaint.width as any,
        },
      });

      // Stations (placed below travelled trips so lines remain continuous and clean)
      addLayer(map, {
        id: 'stations-circle',
        type: 'circle',
        source: 'stations',
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 5, 0.75, 9, 1.8, 12, 3.2],
          'circle-color': ['coalesce', ['get', 'color'], '#64748b'],
          'circle-opacity': 0.65,
          'circle-stroke-color': 'rgba(255, 255, 255, 0.85)',
          'circle-stroke-width': 0.75,
        },
      });

      // Travelled trips (strictly uniform thickness across all routes, no overlapping buildup)
      addLayer(map, {
        id: 'trips-casing',
        type: 'line',
        source: 'trips',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': '#ffffff',
          'line-width': ['interpolate', ['linear'], ['zoom'], 5, 3.2, 8, 4.4, 12, 6.8],
          'line-opacity': 0.9,
        },
      });
      addLayer(map, {
        id: 'trips-line',
        type: 'line',
        source: 'trips',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': ['get', 'color'],
          'line-width': ['interpolate', ['linear'], ['zoom'], 5, 2.2, 8, 3.2, 12, 4.8],
        },
      });

      // Departure and arrival station points for all travelled trips
      addLayer(map, {
        id: 'trip-endpoints-halo',
        type: 'circle',
        source: 'trip-endpoints',
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 5, 4.5, 9, 6.5, 12, 8.5],
          'circle-color': ['get', 'color'],
          'circle-opacity': 0.22,
        },
      });
      addLayer(map, {
        id: 'trip-endpoints-dot',
        type: 'circle',
        source: 'trip-endpoints',
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 5, 2.4, 9, 3.6, 12, 4.8],
          'circle-color': '#ffffff',
          'circle-stroke-color': ['get', 'color'],
          'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 5, 1.6, 9, 2.2, 12, 2.8],
        },
      });

      // Selected trip
      addLayer(map, {
        id: 'selected-glow',
        type: 'line',
        source: 'selected',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': ['get', 'color'],
          'line-width': ['interpolate', ['linear'], ['zoom'], 5, 12, 8, 16, 12, 22],
          'line-opacity': 0.45,
          'line-blur': 4,
        },
      });
      addLayer(map, {
        id: 'selected-casing',
        type: 'line',
        source: 'selected',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': '#ffffff',
          'line-width': ['interpolate', ['linear'], ['zoom'], 5, 5.0, 8, 6.8, 12, 9.5],
        },
      });
      addLayer(map, {
        id: 'selected-line',
        type: 'line',
        source: 'selected',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': ['get', 'color'],
          'line-width': ['interpolate', ['linear'], ['zoom'], 5, 3.4, 8, 4.8, 12, 6.8],
        },
      });

      const stationLabelLayout: any = {
        'text-field': ['get', 'name'],
        'text-font': ['Noto Sans Regular'],
        'text-size': ['interpolate', ['linear'], ['zoom'], 5, 9.5, 11, 11.5],
        'text-anchor': 'left',
        'text-offset': [0.55, 0],
        'text-max-width': 10,
        'text-padding': 6,
      };
      const stationLabelPaint: any = {
        'text-color': '#64748b',
        'text-halo-color': 'rgba(255, 255, 255, 0.9)',
        'text-halo-width': 1.2,
      };

      addLayer(map, {
        id: 'stations-label-major',
        type: 'symbol',
        source: 'stations',
        minzoom: 7,
        filter: ['>=', ['coalesce', ['get', 'ridership'], 0], 2500000],
        layout: stationLabelLayout,
        paint: stationLabelPaint,
      });
      addLayer(map, {
        id: 'stations-label-medium',
        type: 'symbol',
        source: 'stations',
        minzoom: 9,
        filter: ['>=', ['coalesce', ['get', 'ridership'], 0], 600000],
        layout: stationLabelLayout,
        paint: stationLabelPaint,
      });
      addLayer(map, {
        id: 'stations-label-small',
        type: 'symbol',
        source: 'stations',
        minzoom: 11.5,
        layout: stationLabelLayout,
        paint: stationLabelPaint,
      });

      // Selected trip endpoints
      addLayer(map, {
        id: 'endpoint-halo',
        type: 'circle',
        source: 'selected-stations',
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 5, 8, 10, 12],
          'circle-color': ['get', 'color'],
          'circle-opacity': 0.18,
        },
      });
      addLayer(map, {
        id: 'endpoint-dot',
        type: 'circle',
        source: 'selected-stations',
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 5, 4, 10, 5.5],
          'circle-color': '#ffffff',
          'circle-stroke-color': ['get', 'color'],
          'circle-stroke-width': 2.5,
        },
      });
      addLayer(map, {
        id: 'endpoint-label',
        type: 'symbol',
        source: 'selected-stations',
        layout: {
          'text-field': ['get', 'name'],
          'text-font': ['Noto Sans Bold'],
          'text-size': 12,
          'text-anchor': 'bottom',
          'text-offset': [0, -1.1],
          'text-max-width': 10,
          'text-padding': 4,
        },
        paint: {
          'text-color': '#0f172a',
          'text-halo-color': '#ffffff',
          'text-halo-width': 1.6,
        },
      });

      const popup = new Popup({
        closeButton: false,
        closeOnClick: false,
        offset: 12,
        maxWidth: '280px',
      });
      popupRef.current = popup;

      const showPopup = (event: MapLayerMouseEvent) => {
        const feature = event.features?.[0];
        if (!feature) return;
        const props = feature.properties ?? {};
        const color = String(props.color ?? '#e11d48');

        const root = document.createElement('div');
        root.style.display = 'flex';
        root.style.alignItems = 'flex-start';
        root.style.gap = '9px';

        const dot = document.createElement('span');
        dot.style.width = '9px';
        dot.style.height = '9px';
        dot.style.borderRadius = '999px';
        dot.style.background = color;
        dot.style.marginTop = '4px';
        dot.style.flexShrink = '0';

        const text = document.createElement('div');
        const title = document.createElement('div');
        title.style.fontWeight = '600';
        title.style.fontSize = '12.5px';
        title.style.color = '#0f172a';
        title.textContent = `${String(props.fromName ?? '')} → ${String(props.toName ?? '')}`;
        const meta = document.createElement('div');
        meta.style.marginTop = '2px';
        meta.style.fontSize = '11.5px';
        meta.style.color = '#64748b';
        const km = Number(props.distanceKm ?? 0);
        meta.textContent = `${String(props.trainType ?? '')} · ${formatKm(km)}`;
        text.append(title, meta);
        root.append(dot, text);

        map.getCanvas().style.cursor = 'pointer';
        popup.setLngLat(event.lngLat).setDOMContent(root).addTo(map);
      };

      const hidePopup = () => {
        map.getCanvas().style.cursor = '';
        popup.remove();
      };

      const selectFeature = (event: MapLayerMouseEvent) => {
        const id = event.features?.[0]?.properties?.id;
        if (typeof id === 'string') {
          popup.remove();
          onSelectRef.current(id);
        }
      };

      for (const layer of ['trips-line', 'selected-line']) {
        map.on('mousemove', layer, showPopup);
        map.on('mouseleave', layer, hidePopup);
        map.on('click', layer, selectFeature);
      }

      // Deselect when clicking on map background (outside trip lines)
      map.on('click', (event) => {
        const hitFeatures = map.queryRenderedFeatures(event.point, {
          layers: ['trips-line', 'selected-line'].filter((id) => Boolean(map.getLayer(id))),
        });
        if (!hitFeatures || hitFeatures.length === 0) {
          popup.remove();
          onSelectRef.current(null);
        }
      });

      map.resize();
      map.fitBounds(initialBounds, { padding: scope === 'idf' ? 24 : 18, duration: 0 });
      setLoaded(true);
    });

    return () => {
      resizeObserver.disconnect();
      popupRef.current = null;
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Update background network source and bounds when scope changes
  const lastScope = useRef(scope);
  useEffect(() => {
    if (!loaded) return;
    if (lastScope.current === scope) return;
    lastScope.current = scope;
    const map = mapRef.current;
    if (!map) return;

    const netUrl = scope === 'idf' ? '/data/network-idf.geojson?v=20261112-v4' : '/data/network.geojson?v=20261112-v4';
    fetch(netUrl)
      .then((r) => r.json())
      .then((data) => {
        (map.getSource('network') as GeoJSONSource | undefined)?.setData(data);
      })
      .catch(console.error);

    const bounds = scope === 'idf' ? IDF_BOUNDS : FRANCE_BOUNDS;
    map.fitBounds(bounds, { padding: scope === 'idf' ? 24 : 18, duration: 900 });
  }, [scope, loaded]);

  // Update network line colors dynamically when scope changes
  useEffect(() => {
    if (!loaded) return;
    const map = mapRef.current;
    if (!map) return;
    if (!map.getLayer('network-line') || !map.getLayer('network-casing')) return;

    const linePaint = getNetworkLinePaint(scope);
    const casingPaint = getNetworkCasingPaint(scope);

    map.setPaintProperty('network-line', 'line-color', linePaint.color as any);
    map.setPaintProperty('network-line', 'line-width', linePaint.width as any);
    map.setPaintProperty('network-casing', 'line-width', casingPaint.width as any);
    map.setPaintProperty('network-casing', 'line-opacity', casingPaint.opacity as any);
  }, [loaded, scope]);

  // Keep trip geometry in sync
  useEffect(() => {
    if (!loaded) return;
    const source = mapRef.current?.getSource('trips') as GeoJSONSource | undefined;
    source?.setData(tripsData);
  }, [tripsData, loaded]);

  // Keep departure and arrival station points in sync
  useEffect(() => {
    if (!loaded) return;
    const source = mapRef.current?.getSource('trip-endpoints') as GeoJSONSource | undefined;
    source?.setData(tripEndpointsData);
  }, [tripEndpointsData, loaded]);

  // Keep station points in sync
  useEffect(() => {
    if (!loaded) return;
    const source = mapRef.current?.getSource('stations') as GeoJSONSource | undefined;
    source?.setData(stationsData);
  }, [stationsData, loaded]);

  // Highlight selected trip
  useEffect(() => {
    if (!loaded) return;
    const map = mapRef.current;
    if (!map) return;
    (map.getSource('selected') as GeoJSONSource | undefined)?.setData(selectedData);
    (map.getSource('selected-stations') as GeoJSONSource | undefined)?.setData(endpointsData);
  }, [selectedData, endpointsData, loaded]);

  // Zoom to a trip when requested
  const lastFocusToken = useRef<number | null>(null);
  useEffect(() => {
    if (!loaded || !focus || lastFocusToken.current === focus.token) return;
    const trip = trips.find((t) => t.id === focus.id);
    if (!trip || trip.path.length === 0) return;
    lastFocusToken.current = focus.token;
    mapRef.current?.fitBounds(pathBounds(trip.path), {
      padding: { top: 80, bottom: 80, left: 70, right: 70 },
      maxZoom: scope === 'idf' ? 14 : 10,
      duration: 1000,
    });
  }, [focus, trips, loaded, scope]);

  // Recenter map
  const lastReset = useRef(resetToken);
  useEffect(() => {
    if (!loaded) return;
    if (lastReset.current === resetToken) return;
    lastReset.current = resetToken;
    const bounds = scope === 'idf' ? IDF_BOUNDS : FRANCE_BOUNDS;
    mapRef.current?.fitBounds(bounds, { padding: scope === 'idf' ? 24 : 18, duration: 900 });
  }, [resetToken, loaded, scope]);

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#eef2f6]">
      <div ref={containerRef} className="h-full w-full" />

      {!loaded && (
        <div className="absolute inset-0 z-10 grid place-items-center bg-[#eef2f6]">
          <div className="flex flex-col items-center gap-3">
            <Loader2 className="size-6 animate-spin text-brand-600" />
            <p className="text-sm font-medium text-slate-500">Chargement de la carte…</p>
          </div>
        </div>
      )}
    </div>
  );
}
