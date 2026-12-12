import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { provideHostTesting, provideTranslocoTesting } from '@antschw/schwager-app-api/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import en from '../../../i18n/en.json';
import fr from '../../../i18n/fr.json';
import { JourneyStore } from '../core/journey-store';
import type { IdfLine, NationalStation, Network, Trip } from '../core/models';
import type { RegionGrid } from '../core/region-grid';
import { tripFixture } from '../core/trip-fixtures';
import { StatsView } from './stats-view';

const LILLE: NationalStation = {
  id: 'station-a',
  name: 'Lille Flandres',
  lon: 3.07,
  lat: 50.63,
  aliases: [],
  commune: 'Lille',
  ridership: 100000,
  region: 'HDF',
  services: ['TER:L200'],
};

const RER_A: IdfLine = {
  code: 'RER A',
  name: 'RER A',
  shortName: 'A',
  mode: 'RER',
  color: '#E2231A',
  textColor: '#FFFFFF',
};

/** A JourneyStore replaced by plain signals, as the views only read it. */
function storeStub(trips: readonly Trip[], network: Network = 'NATIONAL') {
  return {
    network: signal<Network>(network),
    networkTrips: signal(trips.filter((trip) => trip.network === network)),
    trips: signal(trips),
    nationalStations: signal<readonly NationalStation[]>([LILLE]),
    idfStations: signal([]),
    idfLines: signal<readonly IdfLine[]>([RER_A]),
    regionGrid: signal<RegionGrid | null>(null),
    line: (code: string | null) => (code === 'RER A' ? RER_A : undefined),
  };
}

describe('StatsView', () => {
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
    const fixture = TestBed.createComponent(StatsView);
    fixture.detectChanges();
    return fixture;
  }

  it('shows the figures and the sections for the journeys of the current network', () => {
    store = storeStub([
      tripFixture({ id: '1', trainType: 'TER', distanceKm: 130.4, date: '2026-03-14' }),
      tripFixture({ id: '2', trainType: 'TGV', distanceKm: 130.4, date: '2025-12-05' }),
    ]);
    const page = render().nativeElement as HTMLElement;

    expect(page.textContent).toContain('Unique kilometres');
    expect(page.textContent).toContain('130 km'); // total distance, rounded to whole km
    expect(page.textContent).toContain('Regional (TER)');
    expect(page.textContent).toContain('High-speed (TGV)');
    expect(page.textContent).toContain('Journeys per year');
    expect(page.textContent).toContain('Records');
    expect(page.textContent).toContain('Lille Flandres → Amiens'); // longest and shortest, tied
    expect(page.querySelectorAll('sw-column-chart')).toHaveLength(2); // per year and per month of 2026
    expect(page.querySelector('sw-empty-state')).toBeNull();
    http.verify();
  });

  it('shows the lines with their official colours on the Ile-de-France network', () => {
    store = storeStub(
      [
        tripFixture({
          id: 'a',
          network: 'IDF',
          trainType: 'RER',
          lineCode: 'RER A',
          distanceKm: 40,
        }),
      ],
      'IDF',
    );
    const page = render().nativeElement as HTMLElement;

    expect(page.textContent).toContain('By line');
    expect(page.textContent).toContain('RER A');
    expect(page.textContent).toContain('40 km');
    const bar = page.querySelector<HTMLElement>(
      'section[aria-label="By line"] [style*="background-color"]',
    );
    expect(bar?.style.backgroundColor).toBe('rgb(226, 35, 26)');
    http.verify();
  });

  it('offers to record a journey when there is none', () => {
    store = storeStub([]);
    const fixture = render();
    const page = fixture.nativeElement as HTMLElement;

    const empty = page.querySelector('sw-empty-state');
    expect(empty).not.toBeNull();
    expect(empty?.textContent).toContain('No journey yet.');

    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    empty?.querySelector('button')?.click();
    expect(navigate).toHaveBeenCalledWith(
      [],
      expect.objectContaining({ queryParams: { view: 'trips', add: 1 } }),
    );
    http.verify();
  });
});
