import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { JourneyStore } from './journey-store';
import { regionGridFixture, tripFixture } from './trip-fixtures';

const BASE = '/api/apps/railhunter';

describe('JourneyStore', () => {
  let store: JourneyStore;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [JourneyStore, provideHttpClient(), provideHttpClientTesting()],
    });
    store = TestBed.inject(JourneyStore);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  function load(): void {
    store.load();
    http
      .expectOne(`${BASE}/trips`)
      .flush([
        tripFixture({ id: 'national' }),
        tripFixture({ id: 'idf', network: 'IDF', trainType: 'RER', lineCode: 'RER A' }),
      ]);
    http.expectOne(`${BASE}/network/national/stations`).flush([]);
    http.expectOne(`${BASE}/network/idf/stations`).flush([]);
    http
      .expectOne(`${BASE}/network/idf/lines`)
      .flush([{ code: 'RER A', name: 'RER A', shortName: 'A', mode: 'RER' }]);
    http.expectOne(`${BASE}/network/regions`).flush(regionGridFixture());
  }

  it('loads once, then shows the journeys of the current network only', () => {
    load();
    store.load();

    expect(store.ready()).toBe(true);
    expect(store.networkTrips().map((trip) => trip.id)).toEqual(['national']);
    store.network.set('IDF');
    expect(store.networkTrips().map((trip) => trip.id)).toEqual(['idf']);
    expect(store.line('RER A')?.shortName).toBe('A');
    expect(store.regionGrid()?.at(2.5, 40.5)).toBe('IDF');
    expect(store.regionGrid()?.at(0.5, 40.5)).toBeNull();
  });

  it('can be loaded again after a failure', () => {
    store.load();
    http.expectOne(`${BASE}/trips`).flush('', { status: 500, statusText: 'Error' });
    expect(store.failed()).toBe(true);
    http.match(() => true);

    load();
    expect(store.ready()).toBe(true);
  });

  it('puts a new journey at its place, undated ones last', () => {
    load();
    store.create({ network: 'NATIONAL', fromId: 'a', toId: 'b', trainType: 'TGV' }).subscribe();
    http.expectOne(`${BASE}/trips`).flush(tripFixture({ id: 'undated', date: null }));
    store.create({ network: 'NATIONAL', fromId: 'a', toId: 'b', trainType: 'TGV' }).subscribe();
    http.expectOne(`${BASE}/trips`).flush(tripFixture({ id: 'latest', date: '2026-05-01' }));

    expect(store.networkTrips().map((trip) => trip.id)).toEqual(['latest', 'national', 'undated']);
  });

  it('forgets a deleted journey and its selection', () => {
    load();
    store.selectedTripId.set('national');
    store.remove('national').subscribe();
    http.expectOne(`${BASE}/trips/national`).flush(null);

    expect(store.networkTrips()).toEqual([]);
    expect(store.selectedTripId()).toBeNull();
  });
});
