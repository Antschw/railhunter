import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideHostTesting, provideTranslocoTesting } from '@antschw/schwager-app-api/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import en from '../../../i18n/en.json';
import fr from '../../../i18n/fr.json';
import { JourneyStore } from '../core/journey-store';
import type { NationalStation, Trip } from '../core/models';
import type { RegionGrid } from '../core/region-grid';
import { tripFixture } from '../core/trip-fixtures';
import { AchievementsView } from './achievements-view';

const STATIONS: readonly NationalStation[] = [
  {
    id: 'station-a',
    name: 'Lille Flandres',
    lon: 3.07,
    lat: 50.63,
    aliases: [],
    commune: 'Lille',
    ridership: 100000,
    region: 'HDF',
    services: ['TER:L200'],
  },
];

/** A JourneyStore replaced by plain signals, as the view only reads it. */
function storeStub(trips: readonly Trip[]) {
  return {
    network: signal<'NATIONAL' | 'IDF'>('NATIONAL'),
    networkTrips: signal(trips),
    trips: signal(trips),
    nationalStations: signal<readonly NationalStation[]>(STATIONS),
    idfStations: signal([]),
    idfLines: signal([]),
    regionGrid: signal<RegionGrid | null>(null),
    line: () => undefined,
  };
}

describe('AchievementsView', () => {
  let http: HttpTestingController;
  let store: ReturnType<typeof storeStub>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHostTesting({}),
        provideTranslocoTesting({ 'railhunter/en': en, 'railhunter/fr': fr }),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: JourneyStore, useFactory: () => store },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  function render() {
    const fixture = TestBed.createComponent(AchievementsView);
    fixture.detectChanges();
    return fixture;
  }

  it('summarises the unlocked achievements and draws one progress bar per achievement', () => {
    store = storeStub([tripFixture({ trainType: 'TER' })]);
    const fixture = render();
    const page = fixture.nativeElement as HTMLElement;

    expect(page.textContent).toContain('1 of 12 unlocked'); // the TER journey unlocks Franchouillard
    expect(page.querySelectorAll('article')).toHaveLength(12);
    const bars = page.querySelectorAll('[role="progressbar"]');
    expect(bars).toHaveLength(12);
    const unlockedBar = [...bars].find((bar) => bar.getAttribute('aria-valuenow') === '100');
    expect(unlockedBar?.getAttribute('aria-label')).toBe('Regional regular');
    expect(unlockedBar?.getAttribute('aria-valuemin')).toBe('0');
    expect(unlockedBar?.getAttribute('aria-valuemax')).toBe('100');
    expect(page.textContent).toContain('Unlocked');
    http.verify();
  });

  it('marks the locked cards as muted', () => {
    store = storeStub([]);
    const fixture = render();
    const page = fixture.nativeElement as HTMLElement;

    expect(page.textContent).toContain('0 of 12 unlocked');
    const first = page.querySelector('article h3');
    expect(first?.classList.contains('text-content-muted')).toBe(true);
    http.verify();
  });

  it('filters the cards with the segmented control', () => {
    store = storeStub([tripFixture({ trainType: 'TER' })]);
    const fixture = render();
    const page = fixture.nativeElement as HTMLElement;

    const radios = page.querySelectorAll<HTMLButtonElement>('sw-segmented button[role="radio"]');
    expect(radios).toHaveLength(3);
    radios[1].click(); // "Unlocked"
    fixture.detectChanges();
    expect(page.querySelectorAll('article')).toHaveLength(1);

    radios[2].click(); // "Locked"
    fixture.detectChanges();
    expect(page.querySelectorAll('article')).toHaveLength(11);
    http.verify();
  });
});
