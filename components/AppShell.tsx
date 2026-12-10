'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  BarChart3,
  Check,
  ChevronDown,
  Crown,
  LocateFixed,
  LogOut,
  Map as MapIcon,
  MapPin,
  Plus,
  Route as RouteIcon,
  TrainFront,
  TrendingUp,
  Trophy,
  X,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { IDFStation, IdfMode, NationalTrainType, NetworkScope, SessionUser, Station, Trip } from '@/lib/types';
import {
  IDF_MODES,
  TOTAL_IDF_KM,
  TOTAL_NATIONAL_KM,
  TRAIN_COLORS,
  TRAIN_TYPES_NATIONAL,
} from '@/lib/types';
import { computeStats } from '@/lib/trips';
import { computePassedStationsStats } from '@/lib/stats-helpers';
import { formatKm } from '@/lib/stations';
import { computeAchievements } from '@/lib/achievements';
import { Logo } from './Logo';
import { TripCard } from './TripCard';
import { TripModal } from './TripModal';
import { IdfTripModal } from './IdfTripModal';
import { ConfirmDialog } from './ConfirmDialog';
import { TripsPage } from './TripsPage';
import { StatsPage } from './StatsPage';
import { AchievementsPage } from './AchievementsPage';
import { LeaderboardPage } from './LeaderboardPage';

const RailMap = dynamic(() => import('./RailMap').then((mod) => mod.RailMap), {
  ssr: false,
  loading: () => (
    <div className="grid h-full w-full place-items-center bg-[#eef2f6]">
      <div className="flex flex-col items-center gap-3">
        <span className="size-6 animate-spin rounded-full border-2 border-brand-200 border-t-brand-600" />
        <p className="text-sm font-medium text-slate-500">Chargement de la carte…</p>
      </div>
    </div>
  ),
});

function sortTrips(list: Trip[]): Trip[] {
  return [...list].sort((a, b) => {
    if (a.date && b.date) return b.date.localeCompare(a.date);
    if (a.date) return -1;
    if (b.date) return 1;
    return b.createdAt.localeCompare(a.createdAt);
  });
}

function initialsOf(name: string, email: string): string {
  const fromName = name
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0])
    .slice(0, 2)
    .join('');
  return (fromName || email.slice(0, 1)).toUpperCase();
}

export type AppView = 'map' | 'trips' | 'stats' | 'achievements' | 'leaderboard';

export function AppShell({ user }: { user: SessionUser }) {
  const [currentView, setCurrentView] = useState<AppView>('map');
  const [scope, setScope] = useState<NetworkScope>('national');
  const [trips, setTrips] = useState<Trip[] | null>(null);
  const [nationalStations, setNationalStations] = useState<Station[]>([]);
  const [idfStations, setIdfStations] = useState<IDFStation[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedTripId, setSelectedTripId] = useState<string | null>(null);
  const [focus, setFocus] = useState<{ id: string; token: number } | null>(null);
  const [resetToken, setResetToken] = useState(0);
  const [filter, setFilter] = useState<string>('all');
  const [nationalModal, setNationalModal] = useState<{ mode: 'create' | 'edit'; trip: Trip | null } | null>(null);
  const [idfModalOpen, setIdfModalOpen] = useState(false);
  const [deleting, setDeleting] = useState<Trip | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [toast, setToast] = useState<{ id: number; message: string; tone: 'success' | 'error' } | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const focusToken = useRef(0);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const [tripsRes, stationsRes, idfStationsRes] = await Promise.all([
          fetch('/api/trips', { cache: 'no-store' }),
          fetch('/data/stations.json?v=20261112-v4'),
          fetch('/data/stations-idf.json?v=20261112-v4'),
        ]);
        if (tripsRes.status === 401) {
          window.location.assign('/login');
          return;
        }
        if (!tripsRes.ok) throw new Error('Impossible de charger vos trajets.');
        if (!stationsRes.ok) throw new Error('Impossible de charger les gares nationales.');
        if (!idfStationsRes.ok) throw new Error('Impossible de charger les stations d’Île-de-France.');

        const tripsJson = (await tripsRes.json()) as { trips: Trip[] };
        const stationsJson = (await stationsRes.json()) as Station[];
        const idfStationsJson = (await idfStationsRes.json()) as IDFStation[];

        if (cancelled) return;
        setTrips(sortTrips(tripsJson.trips));
        setNationalStations(stationsJson);
        setIdfStations(idfStationsJson);
        if (tripsJson.trips.length > 0) setSelectedTripId(tripsJson.trips[0].id);
      } catch (error) {
        if (!cancelled) setLoadError(error instanceof Error ? error.message : 'Une erreur est survenue.');
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3600);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (!menuOpen) return;
    function onPointerDown(event: MouseEvent) {
      if (!menuRef.current?.contains(event.target as Node)) setMenuOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setMenuOpen(false);
    }
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

  // Filter trips according to active network scope
  const scopedTrips = useMemo(() => {
    if (!trips) return [];
    return trips.filter((t) => {
      if (scope === 'idf') {
        return (
          t.network === 'idf' ||
          t.trainType === 'Île-de-France' ||
          (IDF_MODES as string[]).includes(t.trainType)
        );
      }
      return (
        t.network !== 'idf' &&
        t.trainType !== 'Île-de-France' &&
        !(IDF_MODES as string[]).includes(t.trainType)
      );
    });
  }, [trips, scope]);

  const activeTotalKm = scope === 'idf' ? TOTAL_IDF_KM : TOTAL_NATIONAL_KM;
  const stats = useMemo(() => computeStats(scopedTrips, activeTotalKm), [scopedTrips, activeTotalKm]);
  const passedStationsStats = useMemo(
    () =>
      computePassedStationsStats(
        scopedTrips,
        scope === 'idf' ? idfStations : nationalStations,
        350,
        scope === 'idf' ? 964 : 2550,
      ),
    [scopedTrips, scope, idfStations, nationalStations],
  );

  const counts = useMemo(() => {
    const map = new Map<string, number>();
    for (const trip of scopedTrips) {
      map.set(trip.trainType, (map.get(trip.trainType) ?? 0) + 1);
    }
    return map;
  }, [scopedTrips]);

  const availableCategories = useMemo(() => {
    const all = scope === 'idf' ? (IDF_MODES as string[]) : (TRAIN_TYPES_NATIONAL as string[]);
    return all.filter((cat) => (counts.get(cat) ?? 0) > 0);
  }, [scope, counts]);

  const visibleTrips = useMemo(() => {
    return scopedTrips.filter((trip) => filter === 'all' || trip.trainType === filter);
  }, [scopedTrips, filter]);

  const focusTrip = useCallback((id: string) => {
    setSelectedTripId(id);
    setFocus({ id, token: ++focusToken.current });
  }, []);

  const handleMapSelect = useCallback((id: string | null) => {
    setSelectedTripId(id);
    if (id) {
      setFocus({ id, token: ++focusToken.current });
      window.setTimeout(() => {
        document.querySelector<HTMLElement>(`[data-trip-id="${id}"]`)?.scrollIntoView({
          block: 'nearest',
          behavior: 'smooth',
        });
      }, 60);
    }
  }, []);

  const handleEditTrip = useCallback((trip: Trip) => {
    if (trip.network === 'idf') {
      setIdfModalOpen(true);
    } else {
      setNationalModal({ mode: 'edit', trip });
    }
  }, []);

  const handleSelectOnMap = useCallback(
    (tripId: string) => {
      const targetTrip = (trips ?? []).find((t) => t.id === tripId);
      if (targetTrip) {
        if (targetTrip.network === 'idf') {
          setScope('idf');
        } else {
          setScope('national');
        }
      }
      setSelectedTripId(tripId);
      setFocus({ id: tripId, token: ++focusToken.current });
      setCurrentView('map');
    },
    [trips],
  );

  const achievementsStats = useMemo(
    () => computeAchievements(trips ?? [], nationalStations),
    [trips, nationalStations],
  );

  const handleNationalSubmit = useCallback(
    async (data: { from: Station; to: Station; date: string; trainType: NationalTrainType }) => {
      const editing = nationalModal?.mode === 'edit' ? nationalModal.trip : null;
      const res = await fetch(editing ? `/api/trips/${editing.id}` : '/api/trips', {
        method: editing ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fromId: data.from.id,
          toId: data.to.id,
          date: data.date || null,
          trainType: data.trainType,
          network: 'national',
        }),
      });
      const payload = (await res.json().catch(() => ({}))) as { trip?: Trip; error?: string };
      if (res.status === 401) {
        window.location.assign('/login');
        throw new Error('Session expirée.');
      }
      if (!res.ok || !payload.trip) {
        throw new Error(payload.error ?? 'Impossible d’enregistrer ce trajet.');
      }

      const saved = payload.trip;
      setTrips((prev) => sortTrips([saved, ...(prev ?? []).filter((trip) => trip.id !== saved.id)]));
      setFilter('all');
      setNationalModal(null);
      setSelectedTripId(saved.id);
      setFocus({ id: saved.id, token: ++focusToken.current });
      setToast({
        id: Date.now(),
        message: editing ? 'Trajet mis à jour.' : 'Trajet national ajouté à votre réseau.',
        tone: 'success',
      });
    },
    [nationalModal],
  );

  const handleIdfSubmit = useCallback(
    async (data: {
      fromId: string;
      toId: string;
      lineCode: string;
      date: string;
      trainType: IdfMode;
    }) => {
      const res = await fetch('/api/trips', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fromId: data.fromId,
          toId: data.toId,
          lineCode: data.lineCode,
          date: data.date || null,
          trainType: data.trainType,
          network: 'idf',
        }),
      });
      const payload = (await res.json().catch(() => ({}))) as { trip?: Trip; error?: string };
      if (res.status === 401) {
        window.location.assign('/login');
        throw new Error('Session expirée.');
      }
      if (!res.ok || !payload.trip) {
        throw new Error(payload.error ?? 'Impossible d’enregistrer ce trajet en Île-de-France.');
      }

      const saved = payload.trip;
      setTrips((prev) => sortTrips([saved, ...(prev ?? []).filter((trip) => trip.id !== saved.id)]));
      setFilter('all');
      setIdfModalOpen(false);
      setSelectedTripId(saved.id);
      setFocus({ id: saved.id, token: ++focusToken.current });
      setToast({
        id: Date.now(),
        message: 'Trajet Île-de-France ajouté à votre réseau.',
        tone: 'success',
      });
    },
    [],
  );

  async function confirmDelete() {
    if (!deleting) return;
    setDeleteBusy(true);
    try {
      const res = await fetch(`/api/trips/${deleting.id}`, { method: 'DELETE' });
      if (res.status === 401) {
        window.location.assign('/login');
        return;
      }
      if (!res.ok) {
        const payload = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(payload.error ?? 'Suppression impossible.');
      }
      const removedId = deleting.id;
      setTrips((prev) => (prev ?? []).filter((trip) => trip.id !== removedId));
      if (selectedTripId === removedId) setSelectedTripId(null);
      setDeleting(null);
      setToast({ id: Date.now(), message: 'Trajet supprimé.', tone: 'success' });
    } catch (error) {
      setToast({
        id: Date.now(),
        message: error instanceof Error ? error.message : 'Suppression impossible.',
        tone: 'error',
      });
    } finally {
      setDeleteBusy(false);
    }
  }

  async function handleLogout() {
    setMenuOpen(false);
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // Ignore
    }
    window.location.assign('/login');
  }

  if (loadError) {
    return (
      <div className="grid h-dvh place-items-center bg-paper px-6">
        <div className="max-w-sm text-center">
          <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-rose-50 text-rose-600">
            <X className="size-6" />
          </span>
          <h1 className="mt-4 text-lg font-semibold text-ink">La carte n’a pas pu se charger</h1>
          <p className="mt-1.5 text-sm text-muted">{loadError}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-5 h-10 rounded-xl bg-brand-600 px-5 text-sm font-semibold text-white transition hover:bg-brand-700"
          >
            Réessayer
          </button>
        </div>
      </div>
    );
  }

  if (trips === null) {
    return (
      <div className="grid h-dvh place-items-center bg-paper">
        <div className="flex flex-col items-center gap-4">
          <Logo />
          <span className="size-6 animate-spin rounded-full border-2 border-brand-200 border-t-brand-600" />
          <p className="text-sm font-medium text-slate-500">Préparation de vos réseaux…</p>
        </div>
      </div>
    );
  }

  const initials = initialsOf(user.name, user.email);
  const totalKmLabel = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(stats.uniqueKm);

  return (
    <div className="flex h-dvh flex-col bg-paper">
      <header className="relative z-40 shrink-0 border-b border-line bg-white">
        <div className="flex h-16 items-center justify-between gap-3 px-4 sm:px-5 lg:px-6">
          <div className="flex min-w-0 items-center gap-3 sm:gap-5">
            <Logo />
            <span className="hidden h-5 w-px bg-line sm:block" />

            {/* Main Navigation Tabs */}
            <nav className="flex items-center gap-1 rounded-xl bg-slate-100/90 p-1">
              <button
                type="button"
                onClick={() => setCurrentView('map')}
                className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[12.5px] font-semibold transition sm:px-3 ${
                  currentView === 'map'
                    ? 'bg-white text-slate-900 shadow-sm shadow-slate-900/5'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <MapIcon className="size-3.5 text-brand-600" />
                <span>Carte</span>
              </button>
              <button
                type="button"
                onClick={() => setCurrentView('trips')}
                className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[12.5px] font-semibold transition sm:px-3 ${
                  currentView === 'trips'
                    ? 'bg-white text-slate-900 shadow-sm shadow-slate-900/5'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <RouteIcon className="size-3.5 text-blue-600" />
                <span className="hidden xs:inline sm:inline">Mes trajets</span>
                <span className="xs:hidden sm:hidden">Trajets</span>
                <span className="rounded-full bg-slate-200/80 px-1.5 py-0.2 text-[10.5px] font-bold text-slate-700">
                  {trips.length}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setCurrentView('stats')}
                className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[12.5px] font-semibold transition sm:px-3 ${
                  currentView === 'stats'
                    ? 'bg-white text-slate-900 shadow-sm shadow-slate-900/5'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <BarChart3 className="size-3.5 text-indigo-600" />
                <span className="hidden xs:inline sm:inline">Statistiques</span>
                <span className="xs:hidden sm:hidden">Stats</span>
              </button>
              <button
                type="button"
                onClick={() => setCurrentView('achievements')}
                className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[12.5px] font-semibold transition sm:px-3 ${
                  currentView === 'achievements'
                    ? 'bg-white text-slate-900 shadow-sm shadow-slate-900/5'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Trophy className="size-3.5 text-amber-500" />
                <span className="hidden xs:inline sm:inline">Succès</span>
                <span className="xs:hidden sm:hidden">Succès</span>
                <span
                  className={`rounded-full px-1.5 py-0.2 text-[10.5px] font-bold ${
                    achievementsStats.unlockedCount > 0
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-slate-200/80 text-slate-700'
                  }`}
                >
                  {achievementsStats.unlockedCount}/{achievementsStats.totalCount}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setCurrentView('leaderboard')}
                className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[12.5px] font-semibold transition sm:px-3 ${
                  currentView === 'leaderboard'
                    ? 'bg-white text-slate-900 shadow-sm shadow-slate-900/5'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Crown className="size-3.5 text-amber-500" />
                <span className="hidden xs:inline sm:inline">Classement</span>
                <span className="xs:hidden sm:hidden">Top</span>
              </button>
            </nav>

            {/* 1-Click Network Switcher for Map View */}
            {currentView === 'map' && (
              <div className="hidden items-center rounded-xl border border-slate-200/80 bg-white p-0.5 shadow-2xs md:flex">
                <button
                  type="button"
                  onClick={() => {
                    setScope('national');
                    setFilter('all');
                    setSelectedTripId(null);
                    setResetToken((t) => t + 1);
                  }}
                  className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[12px] font-medium transition ${
                    scope === 'national'
                      ? 'bg-slate-100 font-semibold text-slate-900'
                      : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  <span>🚄</span>
                  <span>Réseau National</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setScope('idf');
                    setFilter('all');
                    setSelectedTripId(null);
                    setResetToken((t) => t + 1);
                  }}
                  className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[12px] font-medium transition ${
                    scope === 'idf'
                      ? 'bg-slate-100 font-semibold text-slate-900'
                      : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  <span>🚇</span>
                  <span>Île-de-France</span>
                </button>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => {
                if (scope === 'idf') {
                  setIdfModalOpen(true);
                } else {
                  setNationalModal({ mode: 'create', trip: null });
                }
              }}
              className="flex h-9 items-center gap-1.5 rounded-xl bg-brand-600 px-3 text-[13px] font-semibold text-white shadow-sm shadow-brand-600/20 transition hover:bg-brand-700 focus:outline-none focus-visible:ring-4 focus-visible:ring-brand-500/20"
            >
              <Plus className="size-4" strokeWidth={2.4} />
              <span className="hidden sm:inline">
                {scope === 'idf' ? 'Ajouter un trajet IDF' : 'Ajouter un trajet'}
              </span>
              <span className="sm:hidden">Trajet</span>
            </button>

            <div ref={menuRef} className="relative">
              <button
                type="button"
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen((open) => !open)}
                className="flex items-center gap-2 rounded-xl border border-line bg-white py-1 pl-1 pr-2 transition hover:bg-slate-50"
              >
                <span className="grid size-7 place-items-center rounded-lg bg-night-900 text-[11px] font-semibold text-white">
                  {initials}
                </span>
                <span className="hidden max-w-[150px] text-left md:block">
                  <span className="block truncate text-[12.5px] font-medium leading-tight text-ink">
                    {user.name}
                  </span>
                  <span className="block truncate text-[10.5px] leading-tight text-slate-400">{user.email}</span>
                </span>
                <ChevronDown className="size-3.5 text-slate-400" />
              </button>

              {menuOpen && (
                <div
                  role="menu"
                  className="animate-fade-in absolute right-0 top-[calc(100%+8px)] z-50 w-60 overflow-hidden rounded-xl border border-line bg-white p-1.5 shadow-xl shadow-slate-900/10"
                >
                  <div className="px-2.5 py-2">
                    <p className="truncate text-[12.5px] font-medium text-ink">{user.name}</p>
                    <p className="truncate text-[11px] text-slate-400">{user.email}</p>
                  </div>
                  <div className="my-1 h-px bg-line" />
                  <button
                    type="button"
                    role="menuitem"
                    onClick={handleLogout}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-[13px] font-medium text-slate-600 transition hover:bg-rose-50 hover:text-rose-600"
                  >
                    <LogOut className="size-4" />
                    Se déconnecter
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      <main className="flex min-h-0 flex-1 overflow-hidden">
        {currentView === 'map' ? (
          <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
            {/* Map Section */}
            <section className="relative order-1 h-[44vh] min-h-[300px] w-full shrink-0 lg:order-2 lg:h-full lg:min-h-0 lg:flex-1">
          <RailMap
            scope={scope}
            trips={scopedTrips}
            stations={scope === 'idf' ? idfStations : nationalStations}
            selectedTripId={selectedTripId}
            focus={focus}
            resetToken={resetToken}
            onSelectTrip={handleMapSelect}
          />

          {/* Map Top Status Pill */}
          <div className="absolute left-4 top-4 z-10 hidden items-center gap-2 rounded-xl border border-white/70 bg-white/90 px-3.5 py-2 shadow-sm backdrop-blur lg:flex">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                {scope === 'idf'
                  ? 'Île-de-France (Métro · RER · Transilien · Tram)'
                  : 'Réseau Ferré National (TGV · TER · Intercités)'}
              </p>
              <p className="mt-0.5 text-[13px] font-semibold text-ink">
                {stats.totalTrips === 0
                  ? 'Aucun trajet pour l’instant'
                  : `${stats.totalTrips} trajet${stats.totalTrips > 1 ? 's' : ''} · ${formatKm(stats.uniqueKm)} uniques`}
              </p>
            </div>
            <span className="mx-1.5 h-6 w-px bg-slate-200" />
            <button
              type="button"
              onClick={() => setResetToken((token) => token + 1)}
              className="rounded-lg border border-line bg-white px-2.5 py-1 text-[11.5px] font-medium text-slate-600 shadow-2xs transition hover:border-brand-200 hover:bg-brand-50 hover:text-brand-700"
            >
              Recentrer
            </button>
          </div>

          <button
            type="button"
            onClick={() => setResetToken((token) => token + 1)}
            title={scope === 'idf' ? 'Recentrer sur l’Île-de-France' : 'Recentrer sur la France'}
            aria-label="Recentrer la carte"
            className="absolute right-[10px] top-[86px] z-10 grid size-8 place-items-center rounded-[10px] border border-line bg-white text-slate-500 shadow-md transition hover:bg-slate-50 hover:text-brand-600"
          >
            <LocateFixed className="size-4" />
          </button>

          {/* Legend Bottom Left */}
          <div className="pointer-events-none absolute bottom-4 left-4 z-10 hidden rounded-xl border border-white/70 bg-white/85 px-3 py-2.5 shadow-sm backdrop-blur sm:block">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">
              {scope === 'idf' ? 'Lignes d’Île-de-France' : 'Lignes parcourues'}
            </p>
            {scopedTrips.length === 0 ? (
              <p className="mt-1 text-[11.5px] text-slate-500">
                {scope === 'idf'
                  ? 'Réseau grisé · Ajoutez un trajet pour colorer la section parcourue.'
                  : 'Ajoutez un trajet pour colorer la carte.'}
              </p>
            ) : scope === 'idf' ? (
              <div>
                <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[11px] font-medium text-slate-600">
                  <span className="flex items-center gap-1.5">
                    <span className="size-2 rounded-full" style={{ backgroundColor: '#FFCE00' }} />
                    Métro (1-14)
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="size-2 rounded-full" style={{ backgroundColor: '#E3051C' }} />
                    RER (A-E)
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="size-2 rounded-full" style={{ backgroundColor: '#00A88F' }} />
                    Transilien (H-V)
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="size-2 rounded-full" style={{ backgroundColor: '#5291CE' }} />
                    Tramway (T1-T14)
                  </span>
                </div>
                <p className="mt-1 text-[10.5px] text-slate-400">
                  Sections empruntées aux couleurs IDFM/RATP · Sections non parcourues grisées
                </p>
              </div>
            ) : availableCategories.length === 0 ? (
              <p className="mt-1 text-[11.5px] text-slate-500">Ajoutez un trajet pour colorer la carte.</p>
            ) : (
              <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1">
                {availableCategories.map((type) => (
                  <span key={type} className="flex items-center gap-1.5 text-[11px] font-medium text-slate-600">
                    <span
                      className="size-2 rounded-full"
                      style={{ backgroundColor: TRAIN_COLORS[type] ?? TRAIN_COLORS.Autre }}
                    />
                    {type}
                  </span>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Sidebar */}
        <aside className="order-2 flex min-h-0 w-full flex-1 flex-col border-line bg-white lg:order-1 lg:h-full lg:w-[404px] lg:flex-none lg:border-r">
          <div className="shrink-0 border-b border-line px-5 pb-4 pt-5">
            <div className="flex items-end justify-between gap-3">
              <div>
                <h1 className="text-[19px] font-semibold tracking-tight text-ink">
                  {scope === 'idf' ? 'Vos trajets en Île-de-France' : 'Votre réseau national'}
                </h1>
                <p className="mt-0.5 text-[12.5px] text-muted">
                  {scope === 'idf'
                    ? 'Réseau complet Métro, RER, Transilien & Tramway'
                    : 'TGV, TER, Intercités et trains de nuit'}
                </p>
              </div>
              <span className="mb-0.5 hidden rounded-md bg-slate-100 px-1.5 py-0.5 text-[10.5px] font-semibold text-slate-500 lg:block">
                {stats.totalTrips} au total
              </span>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-2">
              <StatTile icon={TrainFront} value={String(stats.totalTrips)} label="trajets" />
              <StatTile icon={RouteIcon} value={totalKmLabel} label="km uniques" />
              <StatTile
                icon={MapPin}
                value={`${passedStationsStats.passedCount} / ${passedStationsStats.totalStations}`}
                label={scope === 'idf' ? 'stations traversées' : 'gares traversées'}
              />
            </div>

            <div className="mt-2.5 space-y-2 rounded-xl border border-line bg-slate-50/70 px-3 py-2.5">
              <div>
                <div className="flex items-center justify-between text-[11.5px]">
                  <span className="font-medium text-slate-600">
                    {scope === 'idf' ? 'Réseau d’Île-de-France exploré' : 'Réseau ferré français exploré'}
                  </span>
                  <span className="font-semibold text-brand-600">
                    {new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 }).format(stats.networkPercent)} %
                    <span className="ml-1 font-normal text-slate-400">
                      ({formatKm(stats.uniqueKm)} / {scope === 'idf' ? '2 087' : '27 080'} km)
                    </span>
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                  <div
                    className="h-full rounded-full bg-brand-600 transition-all duration-500"
                    style={{ width: `${Math.min(100, Math.max(stats.totalTrips > 0 ? 2 : 0, stats.networkPercent))}%` }}
                  />
                </div>
              </div>

              <div className="border-t border-slate-200/70 pt-2">
                <div className="flex items-center justify-between text-[11.5px]">
                  <span className="font-medium text-slate-600">
                    {scope === 'idf' ? 'Stations traversées' : 'Gares du réseau traversées'}
                  </span>
                  <span className="font-semibold text-indigo-600">
                    {new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 }).format(passedStationsStats.pctPassed)} %
                    <span className="ml-1 font-normal text-slate-400">
                      ({passedStationsStats.passedCount.toLocaleString('fr-FR')} / {passedStationsStats.totalStations.toLocaleString('fr-FR')} {scope === 'idf' ? 'stations' : 'gares'})
                    </span>
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                  <div
                    className="h-full rounded-full bg-indigo-600 transition-all duration-500"
                    style={{
                      width: `${Math.min(100, Math.max(passedStationsStats.passedCount > 0 ? 2 : 0, passedStationsStats.pctPassed))}%`,
                    }}
                  />
                </div>
              </div>
            </div>

            {stats.longest && (
              <div className="mt-2.5 flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-2 text-[11.5px] text-slate-500">
                <TrendingUp className="size-3.5 shrink-0 text-brand-600" />
                <span className="min-w-0 truncate">
                  Plus long trajet ·{' '}
                  <span className="font-medium text-slate-700">
                    {stats.longest.fromName} → {stats.longest.toName}
                  </span>
                </span>
                <span className="ml-auto shrink-0 font-semibold text-slate-700">
                  {formatKm(stats.longest.distanceKm)}
                </span>
              </div>
            )}
          </div>

          {availableCategories.length > 0 && (
            <div className="scrollbar-thin flex shrink-0 items-center gap-1.5 overflow-x-auto border-b border-line px-4 py-2.5">
              <FilterChip
                label="Tous"
                count={scopedTrips.length}
                active={filter === 'all'}
                onClick={() => setFilter('all')}
              />
              {availableCategories.map((cat) => (
                <FilterChip
                  key={cat}
                  label={cat}
                  count={counts.get(cat) ?? 0}
                  color={TRAIN_COLORS[cat] ?? TRAIN_COLORS.Autre}
                  active={filter === cat}
                  onClick={() => setFilter(cat)}
                />
              ))}
            </div>
          )}

          <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto px-2.5 py-2.5">
            {scopedTrips.length === 0 ? (
              <div className="mx-auto mt-6 max-w-[290px] px-3 text-center">
                <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-brand-50 text-brand-600">
                  <TrainFront className="size-6" />
                </span>
                <h2 className="mt-3 text-[15px] font-semibold text-ink">
                  {scope === 'idf' ? 'Aucun trajet en Île-de-France' : 'Votre réseau national est vide'}
                </h2>
                <p className="mt-1 text-[12.5px] leading-relaxed text-muted">
                  {scope === 'idf'
                    ? 'Ajoutez un trajet en Métro, RER, Transilien ou Tramway pour illuminer la ligne.'
                    : 'Ajoutez un premier voyage TGV, TER ou Intercités pour illuminer la ligne.'}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    if (scope === 'idf') setIdfModalOpen(true);
                    else setNationalModal({ mode: 'create', trip: null });
                  }}
                  className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-xl bg-brand-600 px-4 text-[13px] font-semibold text-white shadow-sm shadow-brand-600/20 transition hover:bg-brand-700"
                >
                  <Plus className="size-4" />
                  <span>{scope === 'idf' ? 'Ajouter un trajet IDF' : 'Ajouter un trajet'}</span>
                </button>
              </div>
            ) : visibleTrips.length === 0 ? (
              <div className="mx-auto mt-8 max-w-[260px] text-center">
                <p className="text-[13px] font-medium text-slate-600">Aucun trajet en {filter}.</p>
                <button
                  type="button"
                  onClick={() => setFilter('all')}
                  className="mt-2 text-[12.5px] font-medium text-brand-600 hover:text-brand-700"
                >
                  Afficher tous les trajets
                </button>
              </div>
            ) : (
              <div className="space-y-1">
                {visibleTrips.map((trip) => (
                  <TripCard
                    key={trip.id}
                    trip={trip}
                    active={trip.id === selectedTripId}
                    onSelect={() => focusTrip(trip.id)}
                    onEdit={() => {
                      if (trip.network === 'idf') {
                        setIdfModalOpen(true);
                      } else {
                        setNationalModal({ mode: 'edit', trip });
                      }
                    }}
                    onDelete={() => setDeleting(trip)}
                  />
                ))}
                <p className="px-3 pb-1 pt-3 text-center text-[10.5px] text-slate-400">
                  {scope === 'idf'
                    ? 'Tracés officiels Île-de-France Mobilités & RATP.'
                    : 'Les tracés suivent les lignes réelles du réseau ferré national.'}
                </p>
              </div>
            )}
          </div>
        </aside>
      </div>
    ) : currentView === 'trips' ? (
      <TripsPage
        trips={trips}
        onSelectOnMap={handleSelectOnMap}
        onEditTrip={handleEditTrip}
        onDeleteTrip={(t) => setDeleting(t)}
        onAddTrip={() => {
          if (scope === 'idf') setIdfModalOpen(true);
          else setNationalModal({ mode: 'create', trip: null });
        }}
      />
    ) : currentView === 'stats' ? (
      <StatsPage trips={trips} stations={nationalStations} />
    ) : currentView === 'achievements' ? (
      <AchievementsPage trips={trips} stations={nationalStations} />
    ) : (
      <LeaderboardPage currentUser={user} trips={trips} initialScope={scope} />
    )}
  </main>

      {/* National Modal */}
      <TripModal
        open={nationalModal !== null}
        mode={nationalModal?.mode ?? 'create'}
        stations={nationalStations}
        initialTrip={nationalModal?.trip ?? null}
        onClose={() => setNationalModal(null)}
        onSubmit={handleNationalSubmit}
      />

      {/* Île-de-France Modal */}
      <IdfTripModal
        open={idfModalOpen}
        stations={idfStations}
        onClose={() => setIdfModalOpen(false)}
        onSubmit={handleIdfSubmit}
      />

      <ConfirmDialog
        open={deleting !== null}
        title="Supprimer ce trajet ?"
        description={
          <>
            Le trajet{' '}
            <span className="font-semibold text-ink">
              {deleting?.fromName} → {deleting?.toName}
            </span>{' '}
            sera définitivement retiré de votre bibliothèque.
          </>
        }
        confirmLabel="Supprimer"
        busy={deleteBusy}
        onConfirm={confirmDelete}
        onCancel={() => setDeleting(null)}
      />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="animate-slide-up fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-xl bg-night-900 px-4 py-2.5 text-[13px] font-medium text-white shadow-xl shadow-slate-900/20"
        >
          {toast.tone === 'success' ? (
            <Check className="size-4 text-emerald-400" />
          ) : (
            <X className="size-4 text-rose-400" />
          )}
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
}

function StatTile({ icon: Icon, value, label }: { icon: LucideIcon; value: string; label: string }) {
  return (
    <div className="flex flex-col rounded-xl border border-line bg-white p-2.5 shadow-2xs">
      <div className="flex items-center gap-1.5 text-slate-400">
        <Icon className="size-3.5" />
        <span className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">{label}</span>
      </div>
      <p className="mt-1 text-[16px] font-bold tracking-tight text-ink">{value}</p>
    </div>
  );
}

function FilterChip({
  label,
  count,
  color,
  active,
  onClick,
}: {
  label: string;
  count: number;
  color?: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11.5px] font-semibold transition ${
        active
          ? 'border-brand-600 bg-brand-50 text-brand-700'
          : 'border-line bg-white text-slate-600 hover:border-slate-300'
      }`}
    >
      {color && <span className="size-2 rounded-full" style={{ backgroundColor: color }} />}
      <span>{label}</span>
      <span className={`rounded px-1 text-[10px] ${active ? 'bg-brand-100 text-brand-800' : 'bg-slate-100 text-slate-500'}`}>
        {count}
      </span>
    </button>
  );
}
