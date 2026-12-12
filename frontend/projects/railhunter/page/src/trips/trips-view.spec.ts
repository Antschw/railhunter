import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { provideHostTesting, provideTranslocoTesting } from '@antschw/schwager-app-api/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import en from '../../../i18n/en.json';
import fr from '../../../i18n/fr.json';
import { JourneyStore } from '../core/journey-store';
import type { Trip } from '../core/models';
import { regionGridFixture, tripFixture } from '../core/trip-fixtures';
import { TripsView } from './trips-view';

const BASE = '/api/apps/railhunter';

const TRIPS: Trip[] = [
  tripFixture({
    id: 't1',
    fromName: 'Lille Flandres',
    toName: 'Amiens',
    date: '2026-03-14',
    distanceKm: 130.4,
    trainType: 'TER',
  }),
  tripFixture({
    id: 't2',
    fromName: 'Paris Gare de Lyon',
    toName: 'Lyon Part Dieu',
    date: '2026-05-02',
    distanceKm: 465,
    trainType: 'TGV',
  }),
  tripFixture({
    id: 't3',
    fromName: 'Paris Est',
    toName: 'Strasbourg',
    date: null,
    distanceKm: 500,
    trainType: 'TGV',
    createdAt: '2026-01-01T10:00:00Z',
  }),
];

describe('TripsView', () => {
  let http: HttpTestingController;
  let store: JourneyStore;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        JourneyStore,
        provideRouter([{ path: 'trips', component: TripsView }]),
        provideHostTesting({}),
        provideTranslocoTesting({ 'railhunter/en': en, 'railhunter/fr': fr }),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    store = TestBed.inject(JourneyStore);
  });

  afterEach(() => http.verify());

  async function open(
    url: string,
    trips: Trip[] = TRIPS,
  ): Promise<{ harness: RouterTestingHarness; fixture: ComponentFixture<unknown> }> {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url);
    const fixture = harness.fixture as ComponentFixture<unknown>;
    store.load();
    http.expectOne(`${BASE}/trips`).flush(trips);
    http.expectOne(`${BASE}/network/national/stations`).flush([]);
    http.expectOne(`${BASE}/network/idf/stations`).flush([]);
    http.expectOne(`${BASE}/network/idf/lines`).flush([]);
    http.expectOne(`${BASE}/network/regions`).flush(regionGridFixture());
    fixture.detectChanges();
    return { harness, fixture };
  }

  function text(fixture: ComponentFixture<unknown>): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }

  function cards(fixture: ComponentFixture<unknown>): HTMLElement[] {
    const host = fixture.nativeElement as HTMLElement;
    return Array.from(host.querySelectorAll<HTMLElement>('rh-trip-card'));
  }

  it('lists the journeys of the network with the count and total distance in the header', async () => {
    const { fixture } = await open('/trips');

    expect(text(fixture)).toContain('3 journeys · 1,095 km');
    expect(cards(fixture)).toHaveLength(3);
  });

  it('filters by station name and by train type, and clears the filters', async () => {
    const { fixture } = await open('/trips');

    const host = fixture.nativeElement as HTMLElement;
    const search = host.querySelector('sw-text-field input') as HTMLInputElement;
    search.value = 'amiens';
    search.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(cards(fixture)).toHaveLength(1);

    search.value = 'zzzz';
    search.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(cards(fixture)).toHaveLength(0);
    expect(text(fixture)).toContain('No matching journey');

    const clear = Array.from(host.querySelectorAll<HTMLElement>('sw-empty-state button')).find(
      (b) => b.textContent?.includes('Clear filters'),
    ) as HTMLButtonElement;
    clear.click();
    fixture.detectChanges();
    expect(cards(fixture)).toHaveLength(3);
  });

  it('filters by train type and sorts by distance when asked', async () => {
    const { fixture } = await open('/trips');

    const host = fixture.nativeElement as HTMLElement;
    const selects = host.querySelectorAll<HTMLSelectElement>('select');
    const typeSelect = selects[0];
    typeSelect.value = 'TGV';
    typeSelect.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(cards(fixture)).toHaveLength(2);

    const sortSelect = selects[1];
    sortSelect.value = 'distance';
    sortSelect.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    const names = cards(fixture).map((card) => card.querySelector('article p')?.textContent ?? '');
    expect(names[0]).toContain('Paris Est');
    expect(names[1]).toContain('Paris Gare de Lyon');
  });

  it('goes back to every train type when the network changes', async () => {
    const { fixture } = await open('/trips');

    const host = fixture.nativeElement as HTMLElement;
    const typeSelect = host.querySelectorAll<HTMLSelectElement>('select')[0];
    typeSelect.value = 'TGV';
    typeSelect.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(cards(fixture)).toHaveLength(2);

    store.network.set('IDF');
    fixture.detectChanges();

    expect(typeSelect.value).toBe('ALL');
    expect(cards(fixture)).toHaveLength(0);
    expect(text(fixture)).toContain('No journey recorded yet');
  });

  it('shows the empty state and opens the creation dialog from its action', async () => {
    const { fixture } = await open('/trips', []);

    expect(text(fixture)).toContain('No journey recorded yet');
    const host = fixture.nativeElement as HTMLElement;
    const add = Array.from(host.querySelectorAll<HTMLElement>('sw-empty-state button')).find((b) =>
      b.textContent?.includes('Add a journey'),
    ) as HTMLButtonElement;
    add.click();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('rh-trip-dialog sw-modal')).not.toBeNull();
    expect(text(fixture)).toContain('Add a journey');
  });

  it('opens the creation dialog on ?add=1 and removes the parameter', async () => {
    const { fixture } = await open('/trips?add=1');
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('rh-trip-dialog sw-modal')).not.toBeNull();
    expect(TestBed.inject(Router).url).toBe('/trips');
  });

  it('asks for confirmation before deleting a journey', async () => {
    const { fixture } = await open('/trips');
    const host = fixture.nativeElement as HTMLElement;

    const card = cards(fixture).find((c) =>
      c.textContent?.includes('Lille Flandres'),
    ) as HTMLElement;
    const deleteButton = card.querySelector(
      'sw-icon-button button[aria-label*="Delete"]',
    ) as HTMLButtonElement;
    deleteButton.click();
    fixture.detectChanges();

    expect(text(fixture)).toContain('Delete this journey?');
    expect(text(fixture)).toContain('Lille Flandres');

    const confirm = Array.from(host.querySelectorAll<HTMLElement>('sw-modal button')).find(
      (b) => b.textContent?.trim() === 'Delete',
    ) as HTMLButtonElement;
    confirm.click();

    const request = http.expectOne(`${BASE}/trips/t1`);
    expect(request.request.method).toBe('DELETE');
    request.flush(null);
    fixture.detectChanges();

    expect(cards(fixture)).toHaveLength(2);
    expect(text(fixture)).toContain('2 journeys');
  });
});
