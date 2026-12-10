'use client';

import { useEffect, useState } from 'react';
import {
  Crown,
  Medal,
  Route,
} from 'lucide-react';
import type { NetworkScope, Trip, SessionUser } from '@/lib/types';
import type { LeaderboardEntry } from '@/lib/leaderboard-types';
import { CompareMapModal } from './CompareMapModal';

interface LeaderboardPageProps {
  currentUser: SessionUser;
  trips: Trip[];
  initialScope?: NetworkScope;
}

function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
}

export function LeaderboardPage({
  currentUser,
  trips,
  initialScope = 'national',
}: LeaderboardPageProps) {
  const [scope, setScope] = useState<NetworkScope>(initialScope);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [currentUserRank, setCurrentUserRank] = useState<number | null>(null);
  const [totalTravelers, setTotalTravelers] = useState<number>(0);
  const [loading, setLoading] = useState(true);
  const [activeRival, setActiveRival] = useState<LeaderboardEntry | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setActiveRival(null);
    fetch(`/api/leaderboard?scope=${scope}`)
      .then((res) => res.json())
      .then((data: { leaderboard?: LeaderboardEntry[]; currentUserRank?: number; totalTravelers?: number }) => {
        if (cancelled) return;
        setLeaderboard(data.leaderboard ?? []);
        setCurrentUserRank(data.currentUserRank ?? null);
        setTotalTravelers(data.totalTravelers ?? 0);
        setLoading(false);
      })
      .catch(() => {
        if (cancelled) return;
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [scope]);

  const top3 = leaderboard.slice(0, 3);
  const isIdf = scope === 'idf';

  return (
    <div className="flex-1 overflow-y-auto bg-slate-50/60 p-4 sm:p-6 lg:p-8">
      <div className="mx-auto max-w-6xl space-y-8">
        {/* Top Header */}
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <span className="grid size-9 place-items-center rounded-xl bg-amber-500/15 text-amber-600">
                <Crown className="size-5" />
              </span>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                {isIdf ? 'Classement Île-de-France' : 'Classement Réseau National'}
              </h1>
            </div>
            <p className="mt-1 text-sm text-slate-500">
              {isIdf
                ? 'Le Top 10 des explorateurs du réseau Île-de-France Mobilités (Métro, RER, Transilien & Tramway — 2 087 km).'
                : 'Le Top 10 des explorateurs ayant parcouru le plus grand nombre de kilomètres sur le réseau ferré national (27 080 km).'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Network Scope Switcher (National vs Île-de-France) */}
            <div className="flex items-center rounded-2xl border border-slate-200/90 bg-white p-1 shadow-2xs">
              <button
                type="button"
                onClick={() => setScope('national')}
                className={`flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                  scope === 'national'
                    ? 'bg-slate-900 text-white shadow-2xs'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span>🚄</span>
                <span>Réseau National</span>
              </button>
              <button
                type="button"
                onClick={() => setScope('idf')}
                className={`flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                  scope === 'idf'
                    ? 'bg-indigo-600 text-white shadow-2xs'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span>🚇</span>
                <span>Île-de-France</span>
              </button>
            </div>

            {/* User Rank Card */}
            {currentUserRank && (
              <div className="flex items-center gap-3.5 rounded-2xl border border-line bg-white p-3 shadow-2xs">
                <div className="grid size-10 place-items-center rounded-xl bg-gradient-to-br from-indigo-500 to-brand-600 text-white shadow-sm shadow-brand-500/20">
                  <Medal className="size-5" />
                </div>
                <div>
                  <p className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
                    Votre rang {isIdf ? 'IDF' : 'France'}
                  </p>
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-lg font-extrabold text-slate-900">
                      #{currentUserRank}
                    </span>
                    <span className="text-xs text-slate-500">
                      sur {totalTravelers}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Top 3 Podium Cards */}
        {!loading && top3.length >= 3 && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {/* 2nd Place */}
            <div className="order-2 flex flex-col justify-between rounded-3xl border border-slate-200 bg-white p-5 shadow-xs transition hover:shadow-md sm:order-1 sm:translate-y-3">
              <div className="flex items-center justify-between">
                <span className="flex size-9 items-center justify-center rounded-2xl bg-slate-100 font-extrabold text-slate-700 shadow-2xs">
                  🥈 #2
                </span>
                {top3[1].isCurrentUser && (
                  <span className="rounded-full bg-brand-50 px-2.5 py-0.5 text-[11px] font-bold text-brand-700">
                    C’est vous !
                  </span>
                )}
              </div>
              <div className="my-4 text-center">
                <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-slate-200 text-lg font-bold text-slate-700 shadow-inner">
                  {getInitials(top3[1].name)}
                </span>
                <h3 className="mt-2.5 truncate font-bold text-slate-900">{top3[1].name}</h3>
                <p className="mt-1 text-2xl font-black text-slate-800">
                  {top3[1].uniqueKm.toLocaleString('fr-FR')}{' '}
                  <span className="text-xs font-semibold text-slate-500">km uniques</span>
                </p>
                <p className="text-xs text-slate-500">
                  {top3[1].networkPercent}% du réseau · {top3[1].tripsCount} trajets
                </p>
              </div>
              {!top3[1].isCurrentUser && (
                <button
                  type="button"
                  onClick={() => setActiveRival(top3[1])}
                  className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-100"
                >
                  <Route className="size-3.5 text-indigo-600" />
                  <span>{isIdf ? 'Comparer la carte IDF' : 'Comparer la carte'}</span>
                </button>
              )}
            </div>

            {/* 1st Place - Champion */}
            <div className="order-1 flex flex-col justify-between rounded-3xl border-2 border-amber-300 bg-gradient-to-b from-amber-50/50 via-white to-white p-6 shadow-md shadow-amber-500/10 transition sm:order-2">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1 rounded-2xl bg-amber-400 px-3 py-1 text-xs font-black text-slate-950 shadow-xs">
                  <Crown className="size-4" /> 🥇 1er Champion {isIdf ? 'IDF' : ''}
                </span>
                {top3[0].isCurrentUser && (
                  <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-900">
                    C’est vous !
                  </span>
                )}
              </div>
              <div className="my-4 text-center">
                <span className="mx-auto grid size-16 place-items-center rounded-2xl bg-amber-400 text-xl font-black text-slate-950 shadow-md shadow-amber-400/30 ring-4 ring-amber-100">
                  {getInitials(top3[0].name)}
                </span>
                <h3 className="mt-3 truncate text-lg font-extrabold text-slate-900">
                  {top3[0].name}
                </h3>
                <p className="mt-1 text-3xl font-black text-amber-600">
                  {top3[0].uniqueKm.toLocaleString('fr-FR')}{' '}
                  <span className="text-xs font-semibold text-slate-500">km uniques</span>
                </p>
                <p className="text-xs text-slate-500">
                  {top3[0].networkPercent}% du réseau ·{' '}
                  {isIdf
                    ? `${top3[0].linesCount ?? 0} lignes empruntées`
                    : `${top3[0].regionsCount} régions visitées`}
                </p>
              </div>
              {!top3[0].isCurrentUser && (
                <button
                  type="button"
                  onClick={() => setActiveRival(top3[0])}
                  className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 py-2.5 text-xs font-bold text-white shadow-xs transition hover:brightness-105"
                >
                  <Route className="size-3.5" />
                  <span>{isIdf ? 'Défier sur la carte IDF' : 'Défier et comparer la carte'}</span>
                </button>
              )}
            </div>

            {/* 3rd Place */}
            <div className="order-3 flex flex-col justify-between rounded-3xl border border-amber-200/80 bg-white p-5 shadow-xs transition hover:shadow-md sm:translate-y-5">
              <div className="flex items-center justify-between">
                <span className="flex size-9 items-center justify-center rounded-2xl bg-amber-100/70 font-extrabold text-amber-800 shadow-2xs">
                  🥉 #3
                </span>
                {top3[2].isCurrentUser && (
                  <span className="rounded-full bg-brand-50 px-2.5 py-0.5 text-[11px] font-bold text-brand-700">
                    C’est vous !
                  </span>
                )}
              </div>
              <div className="my-4 text-center">
                <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-amber-100 text-lg font-bold text-amber-900 shadow-inner">
                  {getInitials(top3[2].name)}
                </span>
                <h3 className="mt-2.5 truncate font-bold text-slate-900">{top3[2].name}</h3>
                <p className="mt-1 text-2xl font-black text-slate-800">
                  {top3[2].uniqueKm.toLocaleString('fr-FR')}{' '}
                  <span className="text-xs font-semibold text-slate-500">km uniques</span>
                </p>
                <p className="text-xs text-slate-500">
                  {top3[2].networkPercent}% du réseau · {top3[2].tripsCount} trajets
                </p>
              </div>
              {!top3[2].isCurrentUser && (
                <button
                  type="button"
                  onClick={() => setActiveRival(top3[2])}
                  className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-100"
                >
                  <Route className="size-3.5 text-indigo-600" />
                  <span>{isIdf ? 'Comparer la carte IDF' : 'Comparer la carte'}</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Detailed Leaderboard Table */}
        <div className="overflow-hidden rounded-3xl border border-line bg-white shadow-2xs">
          <div className="flex flex-col gap-1 border-b border-line px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900 sm:text-lg">
                {isIdf
                  ? 'Top 10 des Explorateurs d’Île-de-France'
                  : 'Top 10 des Explorateurs de France'}
              </h2>
              <p className="text-xs text-slate-500">
                {isIdf
                  ? 'Classement calculé sur les sections uniques du réseau Métro, RER, Transilien & Tramway.'
                  : 'Classement calculé sur la base des lignes ferroviaires nationales uniques parcourues.'}
              </p>
            </div>
            <span className="self-start rounded-xl bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700 sm:self-auto">
              {isIdf ? 'Réseau IDFM · 2 087 km' : 'Réseau National · 27 080 km'}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line bg-slate-50/70 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="py-3.5 pl-6 pr-3">Rang</th>
                  <th className="px-3 py-3.5">Voyageur</th>
                  <th className="px-3 py-3.5">Km uniques</th>
                  <th className="px-3 py-3.5">Couverture</th>
                  <th className="px-3 py-3.5">Km totaux</th>
                  <th className="px-3 py-3.5">{isIdf ? 'Lignes IDFM' : 'Régions'}</th>
                  <th className="px-3 py-3.5">{isIdf ? 'Ligne favorite' : 'Train favori'}</th>
                  <th className="py-3.5 pl-3 pr-6 text-right">Comparaison</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {leaderboard.map((entry) => {
                  const isCurrent = entry.isCurrentUser;

                  return (
                    <tr
                      key={entry.id}
                      className={`transition ${
                        isCurrent
                          ? 'bg-brand-50/40 font-semibold hover:bg-brand-50/60'
                          : 'hover:bg-slate-50/80'
                      }`}
                    >
                      {/* Rank */}
                      <td className="whitespace-nowrap py-4 pl-6 pr-3">
                        <span
                          className={`inline-flex size-8 items-center justify-center rounded-xl text-xs font-bold ${
                            entry.rank === 1
                              ? 'bg-amber-400 text-slate-950 shadow-xs'
                              : entry.rank === 2
                              ? 'bg-slate-200 text-slate-800'
                              : entry.rank === 3
                              ? 'bg-amber-100 text-amber-900'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          #{entry.rank}
                        </span>
                      </td>

                      {/* Name & Avatar */}
                      <td className="whitespace-nowrap px-3 py-4">
                        <div className="flex items-center gap-3">
                          <span
                            className={`grid size-9 shrink-0 place-items-center rounded-xl text-xs font-bold ${
                              isCurrent
                                ? 'bg-brand-600 text-white'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {getInitials(entry.name)}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate font-bold text-slate-900">
                              {entry.name}
                            </p>
                            {isCurrent && (
                              <span className="inline-block rounded-md bg-brand-100 px-1.5 py-0.2 text-[10px] font-bold text-brand-800">
                                Vous
                              </span>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* Unique Km */}
                      <td className="whitespace-nowrap px-3 py-4">
                        <span className="font-extrabold text-slate-900">
                          {entry.uniqueKm.toLocaleString('fr-FR')} km
                        </span>
                      </td>

                      {/* Network % with mini bar */}
                      <td className="whitespace-nowrap px-3 py-4">
                        <div className="w-28 space-y-1">
                          <div className="flex justify-between text-xs font-semibold text-slate-700">
                            <span>{entry.networkPercent}%</span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                            <div
                              className={`h-full rounded-full ${isIdf ? 'bg-indigo-600' : 'bg-brand-600'}`}
                              style={{ width: `${Math.min(100, entry.networkPercent)}%` }}
                            />
                          </div>
                        </div>
                      </td>

                      {/* Total Km & Trips */}
                      <td className="whitespace-nowrap px-3 py-4 text-xs text-slate-600">
                        <p className="font-semibold text-slate-800">
                          {entry.totalKm.toLocaleString('fr-FR')} km
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {entry.tripsCount} trajet{entry.tripsCount > 1 ? 's' : ''}
                        </p>
                      </td>

                      {/* Regions or IDF Lines */}
                      <td className="whitespace-nowrap px-3 py-4 text-xs font-semibold text-slate-700">
                        {isIdf
                          ? `${entry.linesCount ?? 0} ligne${(entry.linesCount ?? 0) > 1 ? 's' : ''}`
                          : `${entry.regionsCount} / 12`}
                      </td>

                      {/* Top Train / Line */}
                      <td className="whitespace-nowrap px-3 py-4">
                        <span className="rounded-lg bg-slate-100 px-2 py-1 text-xs font-medium text-slate-700">
                          {entry.topTrainType}
                        </span>
                      </td>

                      {/* Action Button: Compare Map */}
                      <td className="whitespace-nowrap py-4 pl-3 pr-6 text-right">
                        {isCurrent ? (
                          <span className="inline-block text-xs font-medium italic text-slate-400">
                            Votre profil
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setActiveRival(entry)}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 shadow-2xs transition hover:border-indigo-300 hover:bg-indigo-50/50 hover:text-indigo-700"
                          >
                            <Route className="size-3.5 text-indigo-600" />
                            <span>{isIdf ? 'Comparer IDF' : 'Comparer'}</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Comparison Modal */}
      {activeRival && (
        <CompareMapModal
          scope={scope}
          currentUser={currentUser}
          userTrips={trips}
          rivalEntry={activeRival}
          allLeaderboard={leaderboard}
          onSelectRival={(r) => setActiveRival(r)}
          onClose={() => setActiveRival(null)}
        />
      )}
    </div>
  );
}
