'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AttributionControl,
  Map as MapLibreMap,
  NavigationControl,
  ScaleControl,
  setWorkerUrl,
  type GeoJSONSource,
  type LayerSpecification,
} from 'maplibre-gl';
import { Route, X } from 'lucide-react';
import type { NetworkScope, Trip, SessionUser } from '@/lib/types';
import type { LeaderboardEntry } from '@/lib/leaderboard-types';
import { compareNetworks, buildComparisonGeoJSON } from '@/lib/comparison';
import { MAP_STYLE } from '@/lib/map-style';

interface CompareMapModalProps {
  scope: NetworkScope;
  currentUser: SessionUser;
  userTrips: Trip[];
  rivalEntry: LeaderboardEntry;
  allLeaderboard: LeaderboardEntry[];
  onSelectRival: (rival: LeaderboardEntry) => void;
  onClose: () => void;
}

const EMPTY_FC: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: [] };

const FRANCE_BOUNDS: [[number, number], [number, number]] = [
  [-5.2, 41.3],
  [9.6, 51.1],
];

const IDF_BOUNDS: [[number, number], [number, number]] = [
  [1.65, 48.28],
  [3.15, 49.15],
];

function addLayer(map: MapLibreMap, layer: LayerSpecification) {
  if (!map.getLayer(layer.id)) map.addLayer(layer);
}

export function CompareMapModal({
  scope,
  currentUser,
  userTrips,
  rivalEntry,
  allLeaderboard,
  onSelectRival,
  onClose,
}: CompareMapModalProps) {
  const mapContainer = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [rivalTrips, setRivalTrips] = useState<Trip[] | null>(null);
  const [loadingTrips, setLoadingTrips] = useState(true);
  const [filterMode, setFilterMode] = useState<'all' | 'common' | 'userOnly' | 'rivalOnly'>('all');
  const [showDetailsPanel, setShowDetailsPanel] = useState(false);

  // Fetch rival's trips
  useEffect(() => {
    let cancelled = false;
    setLoadingTrips(true);
    fetch(`/api/leaderboard/${rivalEntry.id}/trips`)
      .then((res) => res.json())
      .then((data: { trips?: Trip[] }) => {
        if (cancelled) return;
        setRivalTrips(data.trips ?? []);
        setLoadingTrips(false);
      })
      .catch(() => {
        if (cancelled) return;
        setRivalTrips([]);
        setLoadingTrips(false);
      });

    return () => {
      cancelled = true;
    };
  }, [rivalEntry.id]);

  // Compute network comparison metrics for active scope
  const comparison = useMemo(() => {
    if (!rivalTrips) return null;
    return compareNetworks(
      { id: currentUser.id, name: currentUser.name },
      userTrips,
      { id: rivalEntry.id, name: rivalEntry.name },
      rivalTrips,
      scope,
    );
  }, [currentUser, userTrips, rivalEntry, rivalTrips, scope]);

  // Compute comparison GeoJSON lines for active scope
  const geojson = useMemo(() => {
    if (!rivalTrips) return null;
    return buildComparisonGeoJSON(userTrips, rivalTrips, scope);
  }, [userTrips, rivalTrips, scope]);

  // Map initialization
  useEffect(() => {
    const container = mapContainer.current;
    if (!container) return;
    setWorkerUrl('/maplibre/maplibre-gl-worker.mjs');

    const isIdf = scope === 'idf';

    const map = new MapLibreMap({
      container,
      style: MAP_STYLE as any,
      center: isIdf ? [2.35, 48.85] : [2.35, 46.7],
      zoom: isIdf ? 9.8 : 5.5,
      minZoom: 4,
      maxZoom: 16,
      attributionControl: false,
    });

    mapRef.current = map;
    map.dragRotate.disable();
    map.touchZoomRotate.disableRotation();
    map.keyboard.disableRotation();
    map.addControl(new NavigationControl({ showCompass: false }), 'top-right');
    map.addControl(new ScaleControl({ unit: 'metric' }), 'bottom-left');
    map.addControl(
      new AttributionControl({ compact: true, customAttribution: 'OpenFreeMap · OpenStreetMap' }),
      'bottom-right',
    );

    const resizeObserver = new ResizeObserver(() => map.resize());
    resizeObserver.observe(container);

    map.on('load', async () => {
      try {
        const netUrl = isIdf
          ? '/data/network-idf.geojson?v=20261123-v5'
          : '/data/network.geojson?v=20261123-v5';
        const netRes = await fetch(netUrl);
        const netData = await netRes.json();
        map.addSource('network', { type: 'geojson', data: netData });
        addLayer(map, {
          id: 'network-bg',
          type: 'line',
          source: 'network',
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: {
            'line-color': '#cbd5e1',
            'line-width': ['interpolate', ['linear'], ['zoom'], 5, 0.9, 9, 1.8, 12, 2.8],
            'line-opacity': 0.55,
          },
        });
      } catch {
        // network fallback
      }

      map.addSource('cmp-user', { type: 'geojson', data: EMPTY_FC });
      map.addSource('cmp-rival', { type: 'geojson', data: EMPTY_FC });
      map.addSource('cmp-common', { type: 'geojson', data: EMPTY_FC });

      // User exclusive lines (Green)
      addLayer(map, {
        id: 'cmp-user-line',
        type: 'line',
        source: 'cmp-user',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': '#16a34a',
          'line-width': ['interpolate', ['linear'], ['zoom'], 5, 2.2, 8, 3.2, 12, 4.8],
          'line-opacity': 0.95,
        },
      });

      // Rival exclusive lines (Red)
      addLayer(map, {
        id: 'cmp-rival-line',
        type: 'line',
        source: 'cmp-rival',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': '#dc2626',
          'line-width': ['interpolate', ['linear'], ['zoom'], 5, 2.2, 8, 3.2, 12, 4.8],
          'line-opacity': 0.95,
        },
      });

      // Common shared lines (Blue)
      addLayer(map, {
        id: 'cmp-common-line',
        type: 'line',
        source: 'cmp-common',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': '#2563eb',
          'line-width': ['interpolate', ['linear'], ['zoom'], 5, 2.2, 8, 3.2, 12, 4.8],
          'line-opacity': 1,
        },
      });

      map.fitBounds(isIdf ? IDF_BOUNDS : FRANCE_BOUNDS, { padding: 30, duration: 0 });
      setLoaded(true);
    });

    return () => {
      resizeObserver.disconnect();
      map.remove();
      mapRef.current = null;
    };
  }, [scope]);

  // Update GeoJSON data when loaded and data ready or filter changed
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded || !geojson) return;

    const userSource = map.getSource('cmp-user') as GeoJSONSource | undefined;
    const rivalSource = map.getSource('cmp-rival') as GeoJSONSource | undefined;
    const commonSource = map.getSource('cmp-common') as GeoJSONSource | undefined;

    if (filterMode === 'all') {
      userSource?.setData(geojson.userOnly);
      rivalSource?.setData(geojson.rivalOnly);
      commonSource?.setData(geojson.common);
    } else if (filterMode === 'common') {
      userSource?.setData(EMPTY_FC);
      rivalSource?.setData(EMPTY_FC);
      commonSource?.setData(geojson.common);
    } else if (filterMode === 'userOnly') {
      userSource?.setData(geojson.userOnly);
      rivalSource?.setData(EMPTY_FC);
      commonSource?.setData(EMPTY_FC);
    } else if (filterMode === 'rivalOnly') {
      userSource?.setData(EMPTY_FC);
      rivalSource?.setData(geojson.rivalOnly);
      commonSource?.setData(EMPTY_FC);
    }
  }, [loaded, geojson, filterMode]);

  const isIdf = scope === 'idf';
  const sharedItems = isIdf ? (comparison?.commonLines ?? []) : (comparison?.commonRegions ?? []);
  const userOnlyItems = isIdf ? (comparison?.userOnlyLines ?? []) : (comparison?.userOnlyRegions ?? []);
  const rivalOnlyItems = isIdf ? (comparison?.rivalOnlyLines ?? []) : (comparison?.rivalOnlyRegions ?? []);

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200">
      {/* Top Bar Header */}
      <div className="flex shrink-0 items-center justify-between border-b border-slate-200 bg-white px-4 py-3 shadow-xs sm:px-6">
        <div className="flex flex-wrap items-center gap-3">
          <div className="grid size-10 place-items-center rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 text-white shadow-md shadow-indigo-500/20">
            <Route className="size-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold text-slate-900 sm:text-lg">
                {isIdf ? 'Duel Île-de-France' : 'Duel sur les rails'} :{' '}
                <span className="text-emerald-600">Vous</span> vs{' '}
                <span className="text-red-600">{rivalEntry.name}</span>
              </h2>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-700">
                {isIdf ? '🚇 Réseau IDFM' : '🚄 Réseau National'}
              </span>
              <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-bold text-red-700">
                Rang #{rivalEntry.rank}
              </span>
            </div>
            <p className="text-xs text-slate-500">
              {isIdf
                ? 'Comparaison des lignes Métro, RER, Transilien & Tramway empruntées en Île-de-France'
                : 'Superposition cartographique des lignes empruntées et détection des tronçons communs'}
            </p>
          </div>
        </div>

        {/* Change Rival Selector & Close */}
        <div className="flex items-center gap-2.5">
          <div className="hidden sm:flex items-center gap-1.5 text-xs text-slate-500">
            <span>Changer d’adversaire :</span>
            <select
              value={rivalEntry.id}
              onChange={(e) => {
                const target = allLeaderboard.find((r) => r.id === e.target.value);
                if (target) onSelectRival(target);
              }}
              className="rounded-lg border border-slate-300 bg-slate-50 px-2 py-1 text-xs font-semibold text-slate-800 shadow-2xs hover:bg-white"
            >
              {allLeaderboard
                .filter((r) => r.id !== currentUser.id)
                .map((r) => (
                  <option key={r.id} value={r.id}>
                    #{r.rank} {r.name} ({r.uniqueKm.toLocaleString('fr-FR')} km)
                  </option>
                ))}
            </select>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="grid size-9 place-items-center rounded-xl border border-slate-200 bg-white text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="size-5" />
          </button>
        </div>
      </div>

      {/* Comparison Metrics Ribbon */}
      {comparison && (
        <div className="grid shrink-0 grid-cols-2 divide-x divide-slate-100 border-b border-slate-200 bg-slate-50/90 text-xs sm:grid-cols-4 sm:divide-x">
          {/* User Stats (Green) */}
          <div className="flex items-center gap-3 p-3 sm:px-4">
            <span className="size-3.5 shrink-0 rounded-full bg-emerald-600 shadow-xs shadow-emerald-500/50" />
            <div className="min-w-0">
              <p className="truncate font-bold text-slate-900">
                Vous ({comparison.user.uniqueKm.toLocaleString('fr-FR')} km)
              </p>
              <p className="text-[11px] text-slate-500">
                {comparison.user.networkPercent}% du réseau {isIdf ? 'IDFM' : 'national'} · {comparison.user.tripsCount} trajets
              </p>
            </div>
          </div>

          {/* Rival Stats (Red) */}
          <div className="flex items-center gap-3 p-3 sm:px-4">
            <span className="size-3.5 shrink-0 rounded-full bg-red-600 shadow-xs shadow-red-500/50" />
            <div className="min-w-0">
              <p className="truncate font-bold text-slate-900">
                {comparison.rival.name} ({comparison.rival.uniqueKm.toLocaleString('fr-FR')} km)
              </p>
              <p className="text-[11px] text-slate-500">
                {comparison.rival.networkPercent}% du réseau {isIdf ? 'IDFM' : 'national'} · {comparison.rival.tripsCount} trajets
              </p>
            </div>
          </div>

          {/* Common Shared Network (Blue) */}
          <div className="flex items-center gap-3 bg-blue-50/60 p-3 sm:px-4">
            <span className="size-3.5 shrink-0 rounded-full bg-blue-600 shadow-xs shadow-blue-500/50" />
            <div className="min-w-0">
              <p className="truncate font-bold text-blue-900">
                {comparison.commonKm.toLocaleString('fr-FR')} km en commun
              </p>
              <p className="text-[11px] text-blue-700">
                {comparison.overlapPercent}% de chevauchement mutuel
              </p>
            </div>
          </div>

          {/* Comparison Action / Regions or IDF Lines Toggle */}
          <div className="flex items-center justify-between gap-2 p-3 sm:px-4">
            <div className="min-w-0">
              <p className="font-semibold text-slate-700">
                {sharedItems.length} {isIdf ? 'lignes communes' : 'régions communes'}
              </p>
              <p className="text-[11px] text-slate-500">
                +{userOnlyItems.length} vous / +{rivalOnlyItems.length} {rivalEntry.name.split(' ')[0]}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowDetailsPanel(!showDetailsPanel)}
              className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 shadow-2xs hover:bg-slate-50"
            >
              {showDetailsPanel ? 'Masquer détails' : 'Détails'}
            </button>
          </div>
        </div>
      )}

      {/* Main Map Content Area */}
      <div className="relative flex-1">
        <div ref={mapContainer} className="size-full" />

        {/* Loading Overlay */}
        {loadingTrips && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-white/70 backdrop-blur-xs">
            <div className="flex items-center gap-2.5 rounded-2xl border border-slate-200 bg-white px-5 py-3 shadow-lg">
              <span className="size-5 animate-spin rounded-full border-2 border-indigo-200 border-t-indigo-600" />
              <p className="text-sm font-semibold text-slate-800">
                Chargement des lignes de {rivalEntry.name}…
              </p>
            </div>
          </div>
        )}

        {/* Map Filter Controls Floating Bar */}
        <div className="absolute bottom-6 left-1/2 z-10 -translate-x-1/2 rounded-2xl border border-slate-200/90 bg-white/95 p-1.5 shadow-xl backdrop-blur-md">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setFilterMode('all')}
              className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                filterMode === 'all'
                  ? 'bg-slate-900 text-white shadow-2xs'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <span>Tous les tracés</span>
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('common')}
              className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                filterMode === 'common'
                  ? 'bg-blue-600 text-white shadow-2xs'
                  : 'text-blue-800 hover:bg-blue-50'
              }`}
            >
              <span className="size-2 rounded-full bg-blue-400 ring-2 ring-blue-300" />
              <span>En commun ({comparison?.commonKm} km)</span>
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('userOnly')}
              className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                filterMode === 'userOnly'
                  ? 'bg-emerald-600 text-white shadow-2xs'
                  : 'text-emerald-800 hover:bg-emerald-50'
              }`}
            >
              <span className="size-2 rounded-full bg-emerald-400 ring-2 ring-emerald-300" />
              <span>Vos lignes exclusives</span>
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('rivalOnly')}
              className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                filterMode === 'rivalOnly'
                  ? 'bg-red-600 text-white shadow-2xs'
                  : 'text-red-800 hover:bg-red-50'
              }`}
            >
              <span className="size-2 rounded-full bg-red-400 ring-2 ring-red-300" />
              <span>Lignes exclusives {rivalEntry.name.split(' ')[0]}</span>
            </button>
          </div>
        </div>

        {/* Regions or IDF Lines Detailed Breakdown Panel */}
        {showDetailsPanel && comparison && (
          <div className="absolute right-4 top-4 z-10 max-h-[calc(100%-48px)] w-80 overflow-y-auto rounded-2xl border border-slate-200 bg-white/95 p-4 shadow-xl backdrop-blur-md">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                {isIdf ? 'Répartition des lignes IDFM' : 'Répartition des régions'}
              </h3>
              <button
                type="button"
                onClick={() => setShowDetailsPanel(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="mt-3 space-y-3 text-xs">
              <div>
                <p className="font-bold text-blue-800">
                  🔵 {isIdf ? 'Lignes partagées' : 'Régions partagées'} ({sharedItems.length}) :
                </p>
                <div className="mt-1 flex flex-wrap gap-1">
                  {sharedItems.length === 0 ? (
                    <span className="italic text-slate-400">Aucune</span>
                  ) : (
                    sharedItems.map((item) => (
                      <span
                        key={item}
                        className="rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 text-blue-900"
                      >
                        {item}
                      </span>
                    ))
                  )}
                </div>
              </div>

              <div>
                <p className="font-bold text-emerald-800">
                  🟢 {isIdf ? 'Lignes exclusives à vous' : 'Régions exclusives à vous'} ({userOnlyItems.length}) :
                </p>
                <div className="mt-1 flex flex-wrap gap-1">
                  {userOnlyItems.length === 0 ? (
                    <span className="italic text-slate-400">Aucune</span>
                  ) : (
                    userOnlyItems.map((item) => (
                      <span
                        key={item}
                        className="rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-emerald-900"
                      >
                        {item}
                      </span>
                    ))
                  )}
                </div>
              </div>

              <div>
                <p className="font-bold text-red-800">
                  🔴 {isIdf ? 'Lignes exclusives à' : 'Régions exclusives à'} {rivalEntry.name.split(' ')[0]} ({rivalOnlyItems.length}) :
                </p>
                <div className="mt-1 flex flex-wrap gap-1">
                  {rivalOnlyItems.length === 0 ? (
                    <span className="italic text-slate-400">Aucune</span>
                  ) : (
                    rivalOnlyItems.map((item) => (
                      <span
                        key={item}
                        className="rounded-md border border-red-200 bg-red-50 px-2 py-0.5 text-red-900"
                      >
                        {item}
                      </span>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
