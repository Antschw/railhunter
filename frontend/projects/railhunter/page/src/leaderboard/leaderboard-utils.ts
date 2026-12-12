import { computed, type Signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { TranslocoService } from '@jsverse/transloco';

import type { Comparison, Leaderboard, Network, TrainType } from '../core/models';
import { TRAIN_COLORS } from '../core/train-colors';

/** The three segments of the comparison bar, as percentages of the compared total. */
export interface ComparisonSegments {
  readonly onlyMe: number;
  readonly common: number;
  readonly onlyThem: number;
}

/** Width of the coverage bar, clamped between 0 and 100. */
export function coverageWidth(networkPercent: number): number {
  return Math.min(100, Math.max(0, networkPercent));
}

/**
 * The three parts of the comparison bar as percentages of the total compared kilometres.
 * A comparison without any kilometre gives three empty segments.
 */
export function comparisonSegments(comparison: Comparison | null): ComparisonSegments {
  const empty = { onlyMe: 0, common: 0, onlyThem: 0 };
  if (comparison === null) return empty;
  const total = comparison.callerOnlyKm + comparison.commonKm + comparison.otherOnlyKm;
  if (total <= 0) return empty;
  return {
    onlyMe: (comparison.callerOnlyKm / total) * 100,
    common: (comparison.commonKm / total) * 100,
    onlyThem: (comparison.otherOnlyKm / total) * 100,
  };
}

/** Whether the caller appears among the entries, that is in the top ten. */
export function callerInTopTen(board: Leaderboard): boolean {
  return board.entries.some((entry) => entry.currentUser);
}

/** The official colour of a train type, as data. */
export function trainColor(type: TrainType): string {
  return TRAIN_COLORS[type];
}

/** Formats a percentage given on a 0–100 scale in the given language, with one decimal at most. */
export function formatPercent(percent: number, language: string): string {
  return new Intl.NumberFormat(language, {
    style: 'percent',
    maximumFractionDigits: 1,
  }).format(percent / 100);
}

/** The translation key of the regions or lines counts of a comparison, per network. */
export function countsKey(
  network: Network,
): 'railhunter.leaderboard.dialog.regionsCounts' | 'railhunter.leaderboard.dialog.linesCounts' {
  return network === 'IDF'
    ? 'railhunter.leaderboard.dialog.linesCounts'
    : 'railhunter.leaderboard.dialog.regionsCounts';
}

/** The counts of the regions (national) or lines (Ile-de-France) of a comparison, keyed for the translation. */
export function countsParams(network: Network, comparison: Comparison): Record<string, number> {
  return network === 'IDF'
    ? {
        common: comparison.commonLines,
        onlyMe: comparison.callerOnlyLines,
        onlyThem: comparison.otherOnlyLines,
      }
    : {
        common: comparison.commonRegions,
        onlyMe: comparison.callerOnlyRegions,
        onlyThem: comparison.otherOnlyRegions,
      };
}

/**
 * The active language, re-read whenever the language changes.
 *
 * @remarks The computed reads the `toSignal` of `langChanges$` so that a language switch re-renders
 * the formatted figures of the view.
 */
export function activeLanguage(transloco: TranslocoService): Signal<string> {
  const lang = toSignal(transloco.langChanges$, { initialValue: transloco.getActiveLang() });
  return computed(() => lang());
}
