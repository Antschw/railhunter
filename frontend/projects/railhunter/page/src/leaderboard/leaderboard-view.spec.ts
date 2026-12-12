import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideHostTesting, provideTranslocoTesting } from '@antschw/schwager-app-api/testing';
import { provideTranslocoScope } from '@jsverse/transloco';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import en from '../../../i18n/en.json';
import fr from '../../../i18n/fr.json';
import { JourneyStore } from '../core/journey-store';
import type { Comparison, Leaderboard, LeaderboardEntry } from '../core/models';
import { tripFixture } from '../core/trip-fixtures';
import { LeaderboardView } from './leaderboard-view';

const BASE = '/api/apps/railhunter';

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

describe('LeaderboardView', () => {
  let http: HttpTestingController;
  let store: JourneyStore;
  let fixture: ComponentFixture<LeaderboardView>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHostTesting({}),
        provideTranslocoTesting({ 'railhunter/en': en, 'railhunter/fr': fr }),
        provideTranslocoScope('railhunter'),
        provideHttpClient(),
        provideHttpClientTesting(),
        JourneyStore,
      ],
    });
    http = TestBed.inject(HttpTestingController);
    store = TestBed.inject(JourneyStore);
    fixture = TestBed.createComponent(LeaderboardView);
  });

  afterEach(() => http.verify({ ignoreCancelled: true }));

  function element(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function text(): string {
    return element().textContent ?? '';
  }

  function clickButton(label: string): void {
    const button = Array.from(element().querySelectorAll('sw-button'))
      .find((el) => el.textContent?.includes(label))
      ?.querySelector('button');
    expect(button).toBeDefined();
    button?.click();
  }

  function loadBoard(board: Leaderboard): void {
    fixture.detectChanges();
    http.expectOne(`${BASE}/leaderboard?network=${board.network}`).flush(board);
    fixture.detectChanges();
  }

  it('shows the ranking of the current network', () => {
    loadBoard(
      boardFixture({
        entries: [
          entryFixture(),
          entryFixture({ rank: 2, userId: 'user-2', displayName: 'Bob', currentUser: true }),
        ],
      }),
    );

    expect(text()).toContain('#1');
    expect(text()).toContain('#2');
    expect(text()).toContain('Alice');
    expect(text()).toContain('Bob');
    expect(text()).toContain('You');
    expect(text()).toContain('1,500 km');
  });

  it('cancels the request and reloads when the network changes', () => {
    fixture.detectChanges();
    const previous = http.expectOne(`${BASE}/leaderboard?network=NATIONAL`);

    store.network.set('IDF');
    fixture.detectChanges();

    expect(previous.cancelled).toBe(true);
    http
      .expectOne(`${BASE}/leaderboard?network=IDF`)
      .flush(boardFixture({ network: 'IDF', entries: [entryFixture({ displayName: 'Zoe' })] }));
    fixture.detectChanges();

    expect(text()).toContain('Zoe');
  });

  it('reloads when the number of journeys of the caller changes', () => {
    loadBoard(boardFixture());

    store.create({ network: 'NATIONAL', fromId: 'a', toId: 'b', trainType: 'TER' }).subscribe();
    http.expectOne(`${BASE}/trips`).flush(tripFixture());
    fixture.detectChanges();

    http.expectOne(`${BASE}/leaderboard?network=NATIONAL`).flush(boardFixture());
    fixture.detectChanges();

    expect(text()).toContain('Alice');
  });

  it('offers to retry when the leaderboard fails to load', () => {
    fixture.detectChanges();
    http
      .expectOne(`${BASE}/leaderboard?network=NATIONAL`)
      .flush('', { status: 500, statusText: 'Error' });
    fixture.detectChanges();

    expect(text()).toContain('Try again');

    clickButton('Try again');
    fixture.detectChanges();
    http.expectOne(`${BASE}/leaderboard?network=NATIONAL`).flush(boardFixture());
    fixture.detectChanges();

    expect(text()).toContain('Alice');
  });

  it('shows an empty state when no traveller has a journey on the network', () => {
    loadBoard(boardFixture({ entries: [], currentUserRank: null }));

    expect(text()).toContain('No traveller has recorded a journey on this network yet.');
    expect(text()).toContain('Add a journey');
  });

  it('gives the rank of a caller outside the top ten', () => {
    loadBoard(boardFixture({ currentUserRank: 42, travellers: 100 }));

    expect(text()).toContain('#42');
    expect(text()).toContain('of 100 travellers');
  });

  it('opens the comparison dialog and shows the shared figures', () => {
    loadBoard(
      boardFixture({ entries: [entryFixture({ userId: 'user-9', displayName: 'Rival' })] }),
    );

    clickButton('Compare');
    fixture.detectChanges();

    expect(element().querySelector('rh-comparison-dialog')).not.toBeNull();
    expect(text()).toContain('Comparison with Rival');
    http
      .expectOne(`${BASE}/leaderboard/user-9/comparison?network=NATIONAL`)
      .flush(comparisonFixture());
    fixture.detectChanges();

    expect(text()).toContain('Only you');
    expect(text()).toContain('In common');
    expect(text()).toContain('Only them');
    expect(text()).toContain('500 km');
    expect(text()).toContain('37.5%');
  });

  it('shows the refusal when the compared traveller is not found', () => {
    loadBoard(
      boardFixture({ entries: [entryFixture({ userId: 'user-9', displayName: 'Rival' })] }),
    );

    clickButton('Compare');
    fixture.detectChanges();
    http
      .expectOne(`${BASE}/leaderboard/user-9/comparison?network=NATIONAL`)
      .flush('', { status: 404, statusText: 'Not Found' });
    fixture.detectChanges();

    expect(text()).toContain('This traveller has no journey to compare.');
  });
});
