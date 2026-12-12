import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { provideHostTesting, provideTranslocoTesting } from '@antschw/schwager-app-api/testing';
import { vi, afterEach, beforeEach, describe, expect, it } from 'vitest';

import en from '../../../i18n/en.json';
import fr from '../../../i18n/fr.json';
import { JourneyStore } from '../core/journey-store';
import { regionGridFixture, tripFixture } from '../core/trip-fixtures';
import { TripCard } from './trip-card';

const BASE = '/api/apps/railhunter';

describe('TripCard', () => {
  let fixture: ComponentFixture<TripCard>;
  let store: JourneyStore;
  let http: HttpTestingController;
  let router: Router;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [TripCard],
      providers: [
        JourneyStore,
        provideRouter([]),
        provideHostTesting({}),
        provideTranslocoTesting({ 'railhunter/en': en, 'railhunter/fr': fr }),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    store = TestBed.inject(JourneyStore);
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    fixture = TestBed.createComponent(TripCard);
  });

  afterEach(() => http.verify());

  function render(trip = tripFixture()): void {
    fixture.componentRef.setInput('trip', trip);
    fixture.detectChanges();
  }

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }

  it('shows the stations, the formatted date and distance', () => {
    render();
    expect(text()).toContain('Lille Flandres');
    expect(text()).toContain('Amiens');
    expect(text()).toContain('130 km');
    expect(text()).toContain('March 14, 2026');
    expect(text()).toContain('Regional (TER)');
  });

  it('shows undated instead of a date and the line badge with its official colours', () => {
    store.load();
    http.expectOne(`${BASE}/trips`).flush([]);
    http.expectOne(`${BASE}/network/national/stations`).flush([]);
    http.expectOne(`${BASE}/network/idf/stations`).flush([]);
    http.expectOne(`${BASE}/network/regions`).flush(regionGridFixture());
    http.expectOne(`${BASE}/network/idf/lines`).flush([
      {
        code: 'RER A',
        name: 'RER A',
        shortName: 'A',
        mode: 'RER',
        color: '#E11D48',
        textColor: '#ffffff',
      },
    ]);

    render(
      tripFixture({
        network: 'IDF',
        trainType: 'RER',
        lineCode: 'RER A',
        date: null,
        distanceKm: 12,
      }),
    );
    const badge = fixture.nativeElement.querySelector('article span') as HTMLElement;
    expect(badge.textContent?.trim()).toBe('A');
    expect(badge.style.backgroundColor).toBe('rgb(225, 29, 72)');
    expect(badge.style.color).toBe('rgb(255, 255, 255)');
    expect(text()).toContain('Undated');
    expect(text()).toContain('12 km');
  });

  it('selects the journey and navigates to the map when asked to show it', () => {
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    render();

    const host = fixture.nativeElement as HTMLElement;
    const buttons = Array.from(host.querySelectorAll<HTMLElement>('sw-button button'));
    const showButton = buttons.find((b) => b.textContent?.includes('Show on map')) as HTMLElement;
    showButton.click();

    expect(store.selectedTripId()).toBe('trip-1');
    expect(navigate).toHaveBeenCalledWith(
      [],
      expect.objectContaining({ queryParams: { view: 'map' }, queryParamsHandling: 'merge' }),
    );
  });

  it('emits edit and delete with the journey', () => {
    render();
    const edited: string[] = [];
    const deleted: string[] = [];
    fixture.componentInstance.edit.subscribe((trip) => edited.push(trip.id));
    fixture.componentInstance.delete.subscribe((trip) => deleted.push(trip.id));

    const iconButtons = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('sw-icon-button button'),
    ) as HTMLButtonElement[];
    const editButton = iconButtons.find((b) =>
      b.getAttribute('aria-label')?.startsWith('Edit journey'),
    );
    const deleteButton = iconButtons.find((b) =>
      b.getAttribute('aria-label')?.startsWith('Delete journey'),
    );
    editButton?.click();
    deleteButton?.click();

    expect(edited).toEqual(['trip-1']);
    expect(deleted).toEqual(['trip-1']);
  });
});
