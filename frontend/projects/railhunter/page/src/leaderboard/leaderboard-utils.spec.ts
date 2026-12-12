import { describe, expect, it } from 'vitest';

import type { Comparison, Leaderboard, LeaderboardEntry } from '../core/models';
import {
  callerInTopTen,
  comparisonSegments,
  countsKey,
  countsParams,
  coverageWidth,
  formatPercent,
  trainColor,
} from './leaderboard-utils';

function entryFixture(overrides: Partial<LeaderboardEntry> = {}): LeaderboardEntry {
  return {
    rank: 1,
    userId: 'user-1',
    displayName: 'Alice',
    hasAvatar: false,
    currentUser: false,
    totalKm: 2000,
    uniqueKm: 1500,
    networkPercent: 5.5,
    trips: 12,
    regions: 3,
    lines: 0,
    topTrainType: 'TGV',
    ...overrides,
  };
}

function boardFixture(overrides: Partial<Leaderboard> = {}): Leaderboard {
  return {
    network: 'NATIONAL',
    entries: [entryFixture()],
    currentUserRank: 1,
    travellers: 10,
    ...overrides,
  };
}

function comparisonFixture(overrides: Partial<Comparison> = {}): Comparison {
  return {
    network: 'NATIONAL',
    other: { userId: 'user-9', displayName: 'Rival' },
    commonKm: 300,
    callerOnlyKm: 500,
    otherOnlyKm: 200,
    overlapPercent: 37.5,
    commonRegions: 2,
    callerOnlyRegions: 4,
    otherOnlyRegions: 1,
    commonLines: 3,
    callerOnlyLines: 5,
    otherOnlyLines: 2,
    ...overrides,
  };
}

describe('coverageWidth', () => {
  it('keeps a percentage inside the bar', () => {
    expect(coverageWidth(5.5)).toBe(5.5);
  });

  it('clamps the percentage between 0 and 100', () => {
    expect(coverageWidth(140)).toBe(100);
    expect(coverageWidth(-3)).toBe(0);
  });
});

describe('comparisonSegments', () => {
  it('splits the bar in proportion of the compared kilometres', () => {
    const segments = comparisonSegments(comparisonFixture());
    expect(segments.onlyMe).toBeCloseTo(50);
    expect(segments.common).toBeCloseTo(30);
    expect(segments.onlyThem).toBeCloseTo(20);
    expect(segments.onlyMe + segments.common + segments.onlyThem).toBeCloseTo(100);
  });

  it('gives three empty segments without a comparison or without kilometres', () => {
    expect(comparisonSegments(null)).toEqual({ onlyMe: 0, common: 0, onlyThem: 0 });
    expect(
      comparisonSegments(comparisonFixture({ commonKm: 0, callerOnlyKm: 0, otherOnlyKm: 0 })),
    ).toEqual({
      onlyMe: 0,
      common: 0,
      onlyThem: 0,
    });
  });
});

describe('callerInTopTen', () => {
  it('finds the caller among the entries', () => {
    expect(callerInTopTen(boardFixture({ entries: [entryFixture({ currentUser: true })] }))).toBe(
      true,
    );
  });

  it('misses a caller outside the entries', () => {
    expect(callerInTopTen(boardFixture({ currentUserRank: 42 }))).toBe(false);
  });
});

describe('trainColor', () => {
  it('gives the official colour of a train type', () => {
    expect(trainColor('TGV')).toBe('#C8102E');
    expect(trainColor('TRAMWAY')).toBe('#3B82F6');
  });
});

describe('formatPercent', () => {
  it('formats a percentage in the given language', () => {
    expect(formatPercent(5.5, 'en')).toBe('5.5%');
    expect(formatPercent(42, 'en')).toBe('42%');
    expect(formatPercent(5.5, 'fr')).toBe('5,5 %');
  });
});

describe('countsKey and countsParams', () => {
  it('counts the regions on the national network', () => {
    const comparison = comparisonFixture();
    expect(countsKey('NATIONAL')).toBe('railhunter.leaderboard.dialog.regionsCounts');
    expect(countsParams('NATIONAL', comparison)).toEqual({ common: 2, onlyMe: 4, onlyThem: 1 });
  });

  it('counts the lines on the Ile-de-France network', () => {
    const comparison = comparisonFixture({ network: 'IDF' });
    expect(countsKey('IDF')).toBe('railhunter.leaderboard.dialog.linesCounts');
    expect(countsParams('IDF', comparison)).toEqual({ common: 3, onlyMe: 5, onlyThem: 2 });
  });
});
