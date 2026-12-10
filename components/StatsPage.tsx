'use client';

import { useMemo } from 'react';
import {
  BarChart3,
  Compass,
  MapPin,
  PieChart,
  Route,
  Sparkles,
  TrainFront,
  TrendingUp,
} from 'lucide-react';
import type { Station, Trip } from '@/lib/types';
import { computeComprehensiveStats } from '@/lib/stats-helpers';
import { formatKm } from '@/lib/stations';

interface StatsPageProps {
  trips: Trip[];
  stations?: Station[];
}

export function StatsPage({ trips, stations = [] }: StatsPageProps) {
  const stats = useMemo(() => computeComprehensiveStats(trips, stations), [trips, stations]);

  const activeRegionsCount = stats.regions.filter((r) => r.kmTravelled > 0).length;

  return (
    <div className="flex-1 overflow-y-auto bg-slate-50/60 p-4 sm:p-6 lg:p-8">
      <div className="mx-auto max-w-6xl space-y-8">
        {/* Top Header */}
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Statistiques & Analyse du Réseau
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Couverture détaillée de vos voyages par gares traversées, régions administratives et types de matériel ferroviaire.
          </p>
        </div>

        {/* Global Key Metrics */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          <div className="rounded-2xl border border-line bg-white p-5 shadow-2xs">
            <div className="flex items-center gap-2 text-slate-400">
              <Route className="size-4 text-brand-600" />
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">Réseau unique</span>
            </div>
            <p className="mt-2 text-2xl font-bold tracking-tight text-brand-600 sm:text-3xl">
              {formatKm(stats.totalKm)}
            </p>
            <p className="mt-1 text-xs text-slate-400">
              {stats.cumulativeKm > stats.totalKm
                ? `${formatKm(stats.cumulativeKm)} cumulés au total`
                : 'lignes uniques sans doublon'}
            </p>
          </div>

          <div className="rounded-2xl border border-line bg-white p-5 shadow-2xs">
            <div className="flex items-center gap-2 text-slate-400">
              <TrainFront className="size-4 text-slate-500" />
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">Trajets</span>
            </div>
            <p className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              {stats.totalTrips}
            </p>
            <p className="mt-1 text-xs text-slate-400">enregistrés dans la bibliothèque</p>
          </div>

          <div className="rounded-2xl border border-line bg-white p-5 shadow-2xs">
            <div className="flex items-center gap-2 text-slate-400">
              <Compass className="size-4 text-emerald-600" />
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">Réseau national</span>
            </div>
            <p className="mt-2 text-2xl font-bold tracking-tight text-emerald-600 sm:text-3xl">
              {stats.pctNationalNetwork} %
            </p>
            <p className="mt-1 text-xs text-slate-400">du réseau ferré de France</p>
          </div>

          <div className="rounded-2xl border border-line bg-white p-5 shadow-2xs">
            <div className="flex items-center gap-2 text-slate-400">
              <MapPin className="size-4 text-indigo-600" />
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">Gares traversées</span>
            </div>
            <p className="mt-2 text-2xl font-bold tracking-tight text-indigo-600 sm:text-3xl">
              {stats.stations.passedCount.toLocaleString('fr-FR')}{' '}
              <span className="text-base font-semibold text-slate-400">
                / {stats.stations.totalStations.toLocaleString('fr-FR')}
              </span>
            </p>
            <p className="mt-1 text-xs text-slate-400">
              {stats.stations.pctPassed} % des gares du réseau
            </p>
          </div>

          <div className="rounded-2xl border border-line bg-white p-5 shadow-2xs">
            <div className="flex items-center gap-2 text-slate-400">
              <MapPin className="size-4 text-amber-500" />
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">Régions</span>
            </div>
            <p className="mt-2 text-2xl font-bold tracking-tight text-amber-600 sm:text-3xl">
              {activeRegionsCount} / {stats.regions.length}
            </p>
            <p className="mt-1 text-xs text-slate-400">régions administratives visitées</p>
          </div>
        </div>

        {/* Section 0: Gares traversées par vos trains */}
        <div className="rounded-2xl border border-line bg-white p-5 shadow-2xs sm:p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2.5">
              <div className="grid size-9 place-items-center rounded-xl bg-indigo-50 text-indigo-600">
                <MapPin className="size-5" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Gares Traversées sur le Réseau Ferré
                </h2>
                <p className="text-xs text-slate-500">
                  Nombre de gares par lesquelles vos trains sont passés (terminus et gares situées sur vos parcours) par rapport à l’ensemble des gares du réseau.
                </p>
              </div>
            </div>
            <div className="flex items-baseline gap-2 self-start rounded-xl bg-indigo-50/80 px-3.5 py-2 sm:self-auto">
              <span className="text-xl font-extrabold text-indigo-700">
                {stats.stations.passedCount.toLocaleString('fr-FR')}
              </span>
              <span className="text-xs font-semibold text-indigo-900/70">
                / {stats.stations.totalStations.toLocaleString('fr-FR')} gares ({stats.stations.pctPassed} %)
              </span>
            </div>
          </div>

          {/* Progress Bar */}
          <div className="mt-4 h-3 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-gradient-to-r from-indigo-500 via-brand-600 to-emerald-500 transition-all duration-500"
              style={{
                width: `${Math.min(100, Math.max(stats.stations.passedCount > 0 ? 2 : 0, stats.stations.pctPassed))}%`,
              }}
            />
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-slate-100 bg-slate-50/60 px-4 py-3">
              <p className="text-xs font-medium text-slate-500">Gares de départ ou d’arrivée</p>
              <p className="mt-1 text-lg font-bold text-slate-900">
                {stats.stations.endpointCount.toLocaleString('fr-FR')} gares
              </p>
            </div>
            <div className="rounded-xl border border-slate-100 bg-slate-50/60 px-4 py-3">
              <p className="text-xs font-medium text-slate-500">Gares traversées en cours de route</p>
              <p className="mt-1 text-lg font-bold text-indigo-600">
                {stats.stations.intermediateCount.toLocaleString('fr-FR')} gares
              </p>
            </div>
            <div className="rounded-xl border border-slate-100 bg-slate-50/60 px-4 py-3">
              <p className="text-xs font-medium text-slate-500">Gares du réseau restant à croiser</p>
              <p className="mt-1 text-lg font-bold text-slate-700">
                {Math.max(0, stats.stations.totalStations - stats.stations.passedCount).toLocaleString('fr-FR')} gares
              </p>
            </div>
          </div>
        </div>

        {/* Section 1: Couverture par Région Administrative */}
        <div className="rounded-2xl border border-line bg-white p-5 shadow-2xs sm:p-6">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2.5">
              <div className="grid size-9 place-items-center rounded-xl bg-brand-50 text-brand-600">
                <MapPin className="size-5" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Couverture par Région Administrative
                </h2>
                <p className="text-xs text-slate-500">
                  Pourcentage du réseau ferré exploité parcouru dans chaque région métropolitaine.
                </p>
              </div>
            </div>
            <span className="self-start rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600 sm:self-auto">
              {stats.regions.length} régions métropolitaines
            </span>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
            {stats.regions.map((reg) => (
              <div
                key={reg.id}
                className="flex flex-col justify-between rounded-xl border border-slate-100 bg-slate-50/50 p-4 transition hover:bg-slate-50 hover:shadow-2xs"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-slate-900">{reg.name}</p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {reg.kmTravelled > 0 ? `${formatKm(reg.kmTravelled)} parcourus` : 'Aucun trajet'} · {reg.tripCount} trajet{reg.tripCount > 1 ? 's' : ''}
                      </p>
                    </div>
                    <span
                      className={`rounded-lg px-2 py-0.5 text-xs font-bold ${
                        reg.pctNetwork > 0 ? 'bg-brand-50 text-brand-700' : 'bg-slate-200/60 text-slate-500'
                      }`}
                    >
                      {reg.pctNetwork} %
                    </span>
                  </div>

                  {/* Progress Bar */}
                  <div className="mt-3.5 h-2.5 w-full overflow-hidden rounded-full bg-slate-200/70">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{
                        width: `${Math.max(reg.pctNetwork, reg.kmTravelled > 0 ? 3 : 0)}%`,
                        backgroundColor: reg.color,
                      }}
                    />
                  </div>
                </div>

                <div className="mt-2.5 flex items-center justify-between text-[11px] text-slate-400">
                  <span>Réseau régional : ~{formatKm(reg.totalNetworkKm)}</span>
                  <span>{reg.kmTravelled > 0 ? `${Math.round((reg.kmTravelled / reg.totalNetworkKm) * 100)} % complété` : 'À découvrir'}</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Section 2: Répartition par Type de Train */}
        <div className="rounded-2xl border border-line bg-white p-5 shadow-2xs sm:p-6">
          <div className="flex items-center gap-2.5">
            <div className="grid size-9 place-items-center rounded-xl bg-purple-50 text-purple-600">
              <TrainFront className="size-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Répartition par Type de Train & Réseau
              </h2>
              <p className="text-xs text-slate-500">
                Part de vos déplacements selon le mode de transport ferroviaire.
              </p>
            </div>
          </div>

          {stats.trainTypes.length === 0 ? (
            <p className="mt-6 text-center text-sm text-slate-400">Aucun trajet pour l’instant.</p>
          ) : (
            <div className="mt-6 space-y-3.5">
              {stats.trainTypes.map((t) => (
                <div key={t.type} className="rounded-xl border border-slate-100 bg-slate-50/50 p-3.5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <span
                        className="size-3 rounded-full shrink-0"
                        style={{ backgroundColor: t.color }}
                      />
                      <span className="text-sm font-bold text-slate-900">{t.type}</span>
                      <span className="rounded-md bg-slate-200/60 px-1.5 py-0.5 text-[11px] font-semibold text-slate-600">
                        {t.tripCount} trajet{t.tripCount > 1 ? 's' : ''}
                      </span>
                    </div>

                    <div className="text-right">
                      <span className="text-sm font-bold text-slate-900">{formatKm(t.kmTravelled)}</span>
                      <span className="ml-2 text-xs font-semibold text-brand-600">({t.pctOfTotalTravelled} %)</span>
                    </div>
                  </div>

                  {/* Progress Bar */}
                  <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-200/70">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{
                        width: `${t.pctOfTotalTravelled}%`,
                        backgroundColor: t.color,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
