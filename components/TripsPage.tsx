'use client';

import { useMemo, useState } from 'react';
import {
  ArrowDownUp,
  ArrowRight,
  Calendar,
  Compass,
  Filter,
  MapPin,
  Pencil,
  Plus,
  Route,
  Search,
  TrainFront,
  Trash2,
} from 'lucide-react';
import type { Trip } from '@/lib/types';
import { TRAIN_COLORS } from '@/lib/types';
import { getIdfLine } from '@/lib/idf-catalog';
import { formatDate, formatKm } from '@/lib/stations';

interface TripsPageProps {
  trips: Trip[];
  onSelectOnMap: (tripId: string) => void;
  onEditTrip: (trip: Trip) => void;
  onDeleteTrip: (trip: Trip) => void;
  onAddTrip: () => void;
}

type SortOption =
  | 'distance-desc'
  | 'distance-asc'
  | 'date-desc'
  | 'date-asc'
  | 'from-asc'
  | 'to-asc';

export function TripsPage({
  trips,
  onSelectOnMap,
  onEditTrip,
  onDeleteTrip,
  onAddTrip,
}: TripsPageProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [networkFilter, setNetworkFilter] = useState<'all' | 'national' | 'idf'>('all');
  const [sortBy, setSortBy] = useState<SortOption>('date-desc');

  const filteredTrips = useMemo(() => {
    let result = [...trips];

    // Filter by network
    if (networkFilter === 'national') {
      result = result.filter((t) => t.network !== 'idf' && t.trainType !== 'Île-de-France');
    } else if (networkFilter === 'idf') {
      result = result.filter((t) => t.network === 'idf' || t.trainType === 'Île-de-France');
    }

    // Filter by search query
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      result = result.filter(
        (t) =>
          t.fromName.toLowerCase().includes(q) ||
          t.toName.toLowerCase().includes(q) ||
          (t.trainType || '').toLowerCase().includes(q) ||
          (t.lineName || '').toLowerCase().includes(q),
      );
    }

    // Sorting
    result.sort((a, b) => {
      switch (sortBy) {
        case 'distance-desc':
          return b.distanceKm - a.distanceKm;
        case 'distance-asc':
          return a.distanceKm - b.distanceKm;
        case 'date-desc': {
          if (a.date && b.date) return b.date.localeCompare(a.date);
          if (a.date) return -1;
          if (b.date) return 1;
          return b.createdAt.localeCompare(a.createdAt);
        }
        case 'date-asc': {
          if (a.date && b.date) return a.date.localeCompare(b.date);
          if (a.date) return 1;
          if (b.date) return -1;
          return a.createdAt.localeCompare(b.createdAt);
        }
        case 'from-asc':
          return a.fromName.localeCompare(b.fromName, 'fr');
        case 'to-asc':
          return a.toName.localeCompare(b.toName, 'fr');
        default:
          return 0;
      }
    });

    return result;
  }, [trips, networkFilter, searchQuery, sortBy]);

  const totalKm = useMemo(() => filteredTrips.reduce((acc, t) => acc + t.distanceKm, 0), [filteredTrips]);

  return (
    <div className="flex-1 overflow-y-auto bg-slate-50/60 p-4 sm:p-6 lg:p-8">
      <div className="mx-auto max-w-6xl space-y-6">
        {/* Top Header */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Mes Trajets
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Historique complet de vos voyages ferroviaires avec classements et filtres détaillés.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onAddTrip}
              className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm shadow-brand-600/20 transition hover:bg-brand-700"
            >
              <Plus className="size-4" strokeWidth={2.4} />
              Ajouter un trajet
            </button>
          </div>
        </div>

        {/* Stats summary banner */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-2xl border border-line bg-white p-4 shadow-2xs">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Total trajets</p>
            <p className="mt-1 text-2xl font-bold tracking-tight text-slate-900">{filteredTrips.length}</p>
          </div>
          <div className="rounded-2xl border border-line bg-white p-4 shadow-2xs">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Distance cumulée</p>
            <p className="mt-1 text-2xl font-bold tracking-tight text-brand-600">{formatKm(totalKm)}</p>
          </div>
          <div className="rounded-2xl border border-line bg-white p-4 shadow-2xs">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Trajet le plus long</p>
            <p className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
              {filteredTrips.length > 0 ? formatKm(Math.max(...filteredTrips.map((t) => t.distanceKm))) : '0 km'}
            </p>
          </div>
          <div className="rounded-2xl border border-line bg-white p-4 shadow-2xs">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Distance moyenne</p>
            <p className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
              {filteredTrips.length > 0 ? formatKm(totalKm / filteredTrips.length) : '0 km'}
            </p>
          </div>
        </div>

        {/* Controls Bar: Search, Network Filter & Sort */}
        <div className="flex flex-col gap-3 rounded-2xl border border-line bg-white p-4 shadow-2xs sm:flex-row sm:items-center sm:justify-between">
          {/* Search Input */}
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Rechercher une gare, une ligne, un train…"
              className="w-full rounded-xl border border-line bg-slate-50/50 py-2 pl-9 pr-3 text-sm text-slate-800 placeholder-slate-400 transition focus:border-brand-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Scope Filter */}
            <div className="flex rounded-xl bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setNetworkFilter('all')}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  networkFilter === 'all'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Tous
              </button>
              <button
                type="button"
                onClick={() => setNetworkFilter('national')}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  networkFilter === 'national'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                National
              </button>
              <button
                type="button"
                onClick={() => setNetworkFilter('idf')}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  networkFilter === 'idf'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Île-de-France
              </button>
            </div>

            {/* Sort Selector */}
            <div className="flex items-center gap-1.5">
              <ArrowDownUp className="size-4 text-slate-400" />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortOption)}
                aria-label="Trier les trajets par"
                className="rounded-xl border border-line bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs transition focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
              >
                <option value="distance-desc">Longueur : Plus long d’abord</option>
                <option value="distance-asc">Longueur : Plus court d’abord</option>
                <option value="date-desc">Date : Plus récent d’abord</option>
                <option value="date-asc">Date : Plus ancien d’abord</option>
                <option value="from-asc">Alphabétique : Gare de départ A-Z</option>
                <option value="to-asc">Alphabétique : Gare d’arrivée A-Z</option>
              </select>
            </div>
          </div>
        </div>

        {/* Trips List Table / Cards */}
        {filteredTrips.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white py-16 text-center">
            <Compass className="size-10 text-slate-300" />
            <h3 className="mt-3 text-base font-semibold text-slate-800">Aucun trajet trouvé</h3>
            <p className="mt-1 max-w-sm text-sm text-slate-500">
              {searchQuery
                ? 'Aucun voyage ne correspond à votre recherche.'
                : 'Commencez à ajouter vos trajets pour construire votre bibliothèque.'}
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {filteredTrips.map((trip) => {
              const idfLine = trip.lineName ? getIdfLine(trip.lineName) : undefined;
              const color = idfLine ? idfLine.color : (TRAIN_COLORS[trip.trainType] ?? TRAIN_COLORS.Autre);
              const label = trip.lineName || trip.trainType;

              return (
                <div
                  key={trip.id}
                  className="group flex flex-col gap-3 rounded-2xl border border-line bg-white p-4 shadow-2xs transition hover:border-slate-300 hover:shadow-sm sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex items-center gap-3.5">
                    {/* Badge */}
                    <span
                      className="grid size-11 shrink-0 place-items-center rounded-xl font-bold text-sm shadow-2xs"
                      style={{
                        backgroundColor: color,
                        color: idfLine ? idfLine.textColor : '#ffffff',
                      }}
                    >
                      {idfLine ? idfLine.shortName : <TrainFront className="size-5" />}
                    </span>

                    {/* Stations */}
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-base font-semibold text-slate-900">
                        <span>{trip.fromName}</span>
                        <ArrowRight className="size-4 shrink-0 text-slate-400" />
                        <span>{trip.toName}</span>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span className="font-medium text-slate-700">{label}</span>
                        <span>•</span>
                        <span>{formatDate(trip.date)}</span>
                        <span>•</span>
                        <span className="font-semibold text-brand-600">{formatKm(trip.distanceKm)}</span>
                      </div>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center justify-end gap-2 pt-2 sm:pt-0">
                    <button
                      type="button"
                      onClick={() => onSelectOnMap(trip.id)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-slate-50/80 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700"
                    >
                      <Route className="size-3.5" />
                      Voir sur la carte
                    </button>
                    <button
                      type="button"
                      onClick={() => onEditTrip(trip)}
                      className="rounded-xl border border-line p-2 text-slate-400 transition hover:border-slate-300 hover:bg-slate-50 hover:text-slate-600"
                      title="Modifier"
                    >
                      <Pencil className="size-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteTrip(trip)}
                      className="rounded-xl border border-line p-2 text-slate-400 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
                      title="Supprimer"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
