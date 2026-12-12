import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { provideHostTesting, provideTranslocoTesting } from '@antschw/schwager-app-api/testing';
import { TranslocoService, provideTranslocoScope } from '@jsverse/transloco';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import en from '../../../i18n/en.json';
import fr from '../../../i18n/fr.json';
import { JourneyStore } from '../core/journey-store';
import type { Trip } from '../core/models';
import { regionGridFixture, tripFixture } from '../core/trip-fixtures';
import { TRAIN_COLORS } from '../core/train-colors';
import {
  FRANCE_BOUNDS,
  IDF_BOUNDS,
  type Bounds,
  type JourneyCollection,
  type MapTheme,
  type StationCollection,
  type TrackCollection,
} from './map-data';
import { MapView } from './map-view';
import { RAIL_MAP, type FitOptions, type RailMapController, type RailMapOptions } from './rail-map';

const BASE = '/api/apps/railhunter';
const NO_TRACKS: TrackCollection = { type: 'FeatureCollection', features: [] };

class FakeMap implements RailMapController {
  tracks: TrackCollection[] = [];
  journeys: JourneyCollection | null = null;
  selected: JourneyCollection | null = null;
  stations: StationCollection | null = null;
  themes: MapTheme[] = [];
  fits: { bounds: Bounds; options: FitOptions }[] = [];
  destroyed = false;

  setTracks(tracks: TrackCollection): void {
    this.tracks.push(tracks);
  }

  setJourneys(
    journeys: JourneyCollection,
    selected: JourneyCollection,
    stations: StationCollection,
  ): void {
    this.journeys = journeys;
    this.selected = selected;
    this.stations = stations;
  }

  setTheme(theme: MapTheme): void {
    this.themes.push(theme);
  }

  fitBounds(bounds: Bounds, options: FitOptions): void {
    this.fits.push({ bounds, options });
  }

  destroy(): void {
    this.destroyed = true;
  }
}

describe('MapView', () => {
  const theme = signal<MapTheme>('light');
  let map: FakeMap;
  let created: RailMapOptions[];
  let create: (options: RailMapOptions) => Promise<RailMapController>;
  let http: HttpTestingController;
  let store: JourneyStore;
  let fixture: ComponentFixture<MapView>;

  const trips: Trip[] = [
    tripFixture({ id: 'a', fromId: 'lille', fromName: 'Lille Flandres', toId: 'amiens' }),
    tripFixture({
      id: 'b',
      trainType: 'TGV',
      date: null,
      fromId: 'paris',
      fromName: 'Paris Nord',
      toId: 'lille',
      toName: 'Lille Flandres',
      distanceKm: 225,
      path: [
        [2.35, 48.88],
        [3.07, 50.63],
      ],
    }),
    tripFixture({
      id: 'c',
      network: 'IDF',
      trainType: 'RER',
      lineCode: 'RER A',
      fromName: 'Nation',
      toName: 'Auber',
      distanceKm: 8.2,
      path: [
        [2.39, 48.84],
        [2.33, 48.87],
      ],
    }),
  ];

  beforeEach(() => {
    theme.set('light');
    map = new FakeMap();
    created = [];
    create = (options) => {
      created.push(options);
      return Promise.resolve(map);
    };
    TestBed.configureTestingModule({
      providers: [
        JourneyStore,
        { provide: RAIL_MAP, useValue: (options: RailMapOptions) => create(options) },
        provideRouter([]),
        provideHostTesting({ theme: { resolved: theme } }),
        provideTranslocoTesting({ 'railhunter/en': en, 'railhunter/fr': fr }),
        provideTranslocoScope('railhunter'),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    store = TestBed.inject(JourneyStore);
    store.load();
    http.expectOne(`${BASE}/trips`).flush(trips);
    http
      .expectOne(`${BASE}/network/national/stations`)
      .flush([{ id: 'lille', name: 'Lille Flandres', lon: 3.0707, lat: 50.6366 }]);
    http.expectOne(`${BASE}/network/idf/stations`).flush([]);
    http.expectOne(`${BASE}/network/regions`).flush(regionGridFixture());
    http.expectOne(`${BASE}/network/idf/lines`).flush([
      {
        code: 'RER A',
        name: 'RER A',
        shortName: 'A',
        mode: 'RER',
        color: '#E2231A',
        textColor: '#fff',
      },
    ]);
  });

  async function open(): Promise<HTMLElement> {
    fixture = TestBed.createComponent(MapView);
    fixture.detectChanges();
    await settle();
    return fixture.nativeElement as HTMLElement;
  }

  async function settle(): Promise<void> {
    await fixture.whenStable();
    await Promise.resolve();
    fixture.detectChanges();
  }

  function answerTracks(path: string): void {
    http.expectOne(`${BASE}/network/${path}/tracks`).flush(NO_TRACKS);
  }

  function text(page: HTMLElement): string {
    return page.textContent?.replace(/\s+/g, ' ') ?? '';
  }

  it('creates the map once rendered, on the whole country, in the theme of the host', async () => {
    theme.set('dark');
    const page = await open();
    answerTracks('national');

    expect(created).toHaveLength(1);
    expect(created[0].theme).toBe('dark');
    expect(created[0].bounds).toBe(FRANCE_BOUNDS);
    expect(page.querySelector('sw-spinner')).toBeNull();
    expect(map.fits).toEqual([{ bounds: FRANCE_BOUNDS, options: { animate: false } }]);
    http.verify();
  });

  it('draws the journeys and the stations of the current network, each in its colour', async () => {
    await open();
    answerTracks('national');

    expect(map.journeys?.features.map((feature) => feature.properties.id)).toEqual(['a', 'b']);
    expect(map.journeys?.features[1].properties.color).toBe(TRAIN_COLORS.TGV);
    expect(map.stations?.features.map((feature) => feature.properties.id)).toEqual([
      'lille',
      'amiens',
      'paris',
    ]);
    expect(map.selected?.features).toEqual([]);
  });

  it('uses the official colour of the line on Ile-de-France', async () => {
    store.network.set('IDF');
    await open();
    answerTracks('idf');

    expect(map.journeys?.features.map((feature) => feature.properties.color)).toEqual(['#E2231A']);
    expect(map.fits).toEqual([{ bounds: IDF_BOUNDS, options: { animate: false } }]);
  });

  it('loads the tracks of a network once, however often the network changes', async () => {
    await open();
    answerTracks('national');

    store.network.set('IDF');
    await settle();
    answerTracks('idf');
    store.network.set('NATIONAL');
    await settle();
    store.network.set('IDF');
    await settle();

    expect(map.tracks.at(-1)).toBe(NO_TRACKS);
    http.verify();
  });

  it('fits the new network when it changes', async () => {
    await open();
    answerTracks('national');

    store.network.set('IDF');
    await settle();
    answerTracks('idf');

    expect(map.fits.at(-1)).toEqual({ bounds: IDF_BOUNDS, options: { animate: true } });
  });

  it('selects the journey that is clicked, shows it and fits on it', async () => {
    const page = await open();
    answerTracks('national');

    created[0].onSelect('b');
    await settle();

    expect(store.selectedTripId()).toBe('b');
    expect(map.selected?.features.map((feature) => feature.properties.id)).toEqual(['b']);
    expect(map.fits.at(-1)).toEqual({
      bounds: [
        [2.35, 48.88],
        [3.07, 50.63],
      ],
      options: { animate: true, maxZoom: 10 },
    });
    const panel = text(page);
    expect(panel).toContain('Selected journey');
    expect(panel).toContain('Paris Nord');
    expect(panel).toContain('Lille Flandres');
    expect(panel).toContain('Unknown');
    expect(panel).toContain('225 km');
    expect(panel).toContain('High-speed (TGV)');
  });

  it('shows the day of a dated journey in the language of the page', async () => {
    store.selectedTripId.set('a');
    const page = await open();
    answerTracks('national');
    expect(text(page)).toContain('March 14, 2026');

    TestBed.inject(TranslocoService).setActiveLang('fr');
    await settle();

    expect(text(page)).toContain('14 mars 2026');
  });

  it('fits a journey selected elsewhere', async () => {
    await open();
    answerTracks('national');

    store.selectedTripId.set('a');
    await settle();

    expect(map.fits.at(-1)?.options).toEqual({ animate: true, maxZoom: 10 });
    expect(map.fits.at(-1)?.bounds).toEqual([
      [2.3, 49.89],
      [3.07, 50.63],
    ]);
  });

  it('clears the selection when the click lands elsewhere, without moving the map', async () => {
    const page = await open();
    answerTracks('national');
    created[0].onSelect('a');
    await settle();
    const fits = map.fits.length;

    created[0].onSelect(null);
    await settle();

    expect(store.selectedTripId()).toBeNull();
    expect(map.selected?.features).toEqual([]);
    expect(map.fits).toHaveLength(fits);
    expect(text(page)).toContain('Your journeys');
  });

  it('closes the selected journey with its button', async () => {
    const page = await open();
    answerTracks('national');
    created[0].onSelect('a');
    await settle();

    (page.querySelector('sw-icon-button button') as HTMLButtonElement).click();
    await settle();

    expect(store.selectedTripId()).toBeNull();
    expect(page.querySelector('sw-icon-button')).toBeNull();
  });

  it('sums up the journeys of the network and offers to add one', async () => {
    const page = await open();
    answerTracks('national');
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    expect(text(page)).toMatch(/Journeys ?2/);
    expect(text(page)).toMatch(/Distance ?355 km/);
    (page.querySelector('aside sw-button button') as HTMLButtonElement).click();

    expect(text(page)).toContain('Add a journey');
    expect(navigate).toHaveBeenCalledWith(
      [],
      expect.objectContaining({
        queryParams: { view: 'trips', add: 1 },
      }),
    );
  });

  it('lists the train types of the network in the legend', async () => {
    const page = await open();
    answerTracks('national');

    const legend = Array.from(page.querySelectorAll('section li')).map((item) =>
      item.textContent?.trim(),
    );
    expect(legend).toEqual(['High-speed (TGV)', 'Regional (TER)']);
  });

  it('repaints the base map when the host changes theme', async () => {
    await open();
    answerTracks('national');
    expect(map.themes).toEqual(['light']);

    theme.set('dark');
    await settle();

    expect(map.themes).toEqual(['light', 'dark']);
  });

  it('removes the map with the view, even when it was still being created', async () => {
    let resolve: (controller: RailMapController) => void = () => undefined;
    const pending = new Promise<RailMapController>((done) => (resolve = done));
    create = () => pending;
    fixture = TestBed.createComponent(MapView);
    fixture.detectChanges();
    await fixture.whenStable();

    fixture.destroy();
    resolve(map);
    await pending;

    expect(map.destroyed).toBe(true);
  });

  it('removes the map when the view is destroyed', async () => {
    await open();
    answerTracks('national');

    fixture.destroy();

    expect(map.destroyed).toBe(true);
  });

  it('shows a message instead of a broken page when the map cannot be drawn', async () => {
    create = () => Promise.reject(new Error('no WebGL'));

    const page = await open();

    expect(page.querySelector('sw-empty-state')).not.toBeNull();
    expect(text(page)).toContain('The map cannot be displayed.');
    expect(page.querySelector('sw-spinner')).toBeNull();
    http.verify();
  });
});
