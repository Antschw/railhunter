'use client';

import { useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Lock,
  Sparkles,
  Trophy,
} from 'lucide-react';
import type { Trip, Station } from '@/lib/types';
import { computeAchievements, type Achievement } from '@/lib/achievements';

interface AchievementsPageProps {
  trips: Trip[];
  stations?: Station[];
}

export function AchievementsPage({ trips, stations }: AchievementsPageProps) {
  const { achievements, unlockedCount, totalCount } = useMemo(
    () => computeAchievements(trips, stations),
    [trips, stations],
  );
  const [filter, setFilter] = useState<'all' | 'unlocked' | 'locked'>('all');

  const filteredAchievements = useMemo(() => {
    if (filter === 'unlocked') return achievements.filter((a) => a.unlocked);
    if (filter === 'locked') return achievements.filter((a) => !a.unlocked);
    return achievements;
  }, [achievements, filter]);

  const completionPct = Math.round((unlockedCount / totalCount) * 100);

  return (
    <div className="flex-1 overflow-y-auto bg-slate-50/60 p-4 sm:p-6 lg:p-8">
      <div className="mx-auto max-w-6xl space-y-8">
        {/* Top Header */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Trophées & Succès
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Débloquez des badges uniques en explorant les lignes, régions et trains de France et d’ailleurs.
            </p>
          </div>

          {/* Unlocked Counter Pill */}
          <div className="flex items-center gap-3 rounded-2xl border border-line bg-white p-3 shadow-2xs">
            <div className="grid size-11 place-items-center rounded-xl bg-amber-50 text-amber-500 shadow-2xs">
              <Trophy className="size-6" />
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Progression</p>
              <p className="text-lg font-bold text-slate-900">
                {unlockedCount} / {totalCount} débloqués
              </p>
            </div>
          </div>
        </div>

        {/* Global Progress Bar */}
        <div className="rounded-2xl border border-line bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between gap-3 text-sm font-semibold">
            <span className="flex items-center gap-2 text-slate-700">
              <Sparkles className="size-4 text-amber-500" />
              Niveau d’accomplissement RailHunter
            </span>
            <span className="text-amber-600">{completionPct} %</span>
          </div>
          <div className="mt-3 h-3 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-gradient-to-r from-amber-400 via-brand-500 to-indigo-600 transition-all duration-700"
              style={{ width: `${completionPct}%` }}
            />
          </div>
        </div>

        {/* Filters */}
        <div className="flex items-center gap-2 border-b border-line pb-3">
          <button
            type="button"
            onClick={() => setFilter('all')}
            className={`rounded-xl px-4 py-2 text-xs font-semibold transition ${
              filter === 'all'
                ? 'bg-slate-900 text-white shadow-2xs'
                : 'bg-white text-slate-600 hover:bg-slate-100 border border-line'
            }`}
          >
            Tous les trophées ({totalCount})
          </button>
          <button
            type="button"
            onClick={() => setFilter('unlocked')}
            className={`rounded-xl px-4 py-2 text-xs font-semibold transition ${
              filter === 'unlocked'
                ? 'bg-emerald-600 text-white shadow-2xs'
                : 'bg-white text-slate-600 hover:bg-slate-100 border border-line'
            }`}
          >
            Débloqués ({unlockedCount})
          </button>
          <button
            type="button"
            onClick={() => setFilter('locked')}
            className={`rounded-xl px-4 py-2 text-xs font-semibold transition ${
              filter === 'locked'
                ? 'bg-slate-700 text-white shadow-2xs'
                : 'bg-white text-slate-600 hover:bg-slate-100 border border-line'
            }`}
          >
            À débloquer ({totalCount - unlockedCount})
          </button>
        </div>

        {/* Trophy Cards Grid */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredAchievements.map((ach) => {
            const isUnlocked = ach.unlocked;

            const toneStyles = {
              bronze: {
                border: isUnlocked ? 'border-amber-200' : 'border-line',
                bgBadge: isUnlocked ? 'bg-amber-100/80 text-amber-900' : 'bg-slate-100 text-slate-400',
                glow: isUnlocked ? 'shadow-amber-500/10' : '',
              },
              silver: {
                border: isUnlocked ? 'border-slate-300' : 'border-line',
                bgBadge: isUnlocked ? 'bg-slate-200 text-slate-800' : 'bg-slate-100 text-slate-400',
                glow: isUnlocked ? 'shadow-slate-500/10' : '',
              },
              gold: {
                border: isUnlocked ? 'border-amber-300 ring-1 ring-amber-300/40' : 'border-line',
                bgBadge: isUnlocked ? 'bg-amber-400 text-slate-900 shadow-md shadow-amber-400/20' : 'bg-slate-100 text-slate-400',
                glow: isUnlocked ? 'shadow-amber-500/20' : '',
              },
              diamond: {
                border: isUnlocked ? 'border-cyan-300 ring-1 ring-cyan-400/50' : 'border-line',
                bgBadge: isUnlocked ? 'bg-gradient-to-br from-cyan-400 to-blue-600 text-white shadow-md' : 'bg-slate-100 text-slate-400',
                glow: isUnlocked ? 'shadow-cyan-500/25' : '',
              },
              special: {
                border: isUnlocked ? 'border-indigo-300 ring-1 ring-indigo-300/40' : 'border-line',
                bgBadge: isUnlocked ? 'bg-gradient-to-br from-indigo-500 to-purple-600 text-white shadow-md' : 'bg-slate-100 text-slate-400',
                glow: isUnlocked ? 'shadow-indigo-500/20' : '',
              },
            }[ach.badgeTone];

            return (
              <div
                key={ach.id}
                className={`relative flex flex-col justify-between overflow-hidden rounded-2xl border bg-white p-5 shadow-2xs transition hover:shadow-md ${toneStyles.border} ${
                  isUnlocked ? 'bg-gradient-to-b from-white to-amber-50/20' : 'opacity-85'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    {/* Icon Badge */}
                    <div
                      className={`grid size-14 shrink-0 place-items-center rounded-2xl text-2xl transition ${toneStyles.bgBadge}`}
                    >
                      <span>{ach.icon}</span>
                    </div>

                    {/* Status Pill */}
                    {isUnlocked ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700 shadow-2xs">
                        <CheckCircle2 className="size-3.5" />
                        Débloqué
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-500">
                        <Lock className="size-3" />
                        Verrouillé
                      </span>
                    )}
                  </div>

                  <div className="mt-4">
                    <h3 className="text-base font-bold text-slate-900">
                      {ach.title}
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-slate-500">
                      {ach.description}
                    </p>
                  </div>
                </div>

                {/* Progress / Status Footer */}
                <div className="mt-5 border-t border-slate-100 pt-3">
                  <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                    <span>Progression</span>
                    <span className={isUnlocked ? 'font-bold text-emerald-600' : 'font-semibold text-slate-700'}>
                      {ach.progressLabel}
                    </span>
                  </div>

                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        isUnlocked
                          ? 'bg-emerald-500'
                          : 'bg-brand-500'
                      }`}
                      style={{ width: `${Math.round(ach.progress * 100)}%` }}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
