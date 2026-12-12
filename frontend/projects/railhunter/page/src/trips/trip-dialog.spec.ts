import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideHostTesting, provideTranslocoTesting } from '@antschw/schwager-app-api/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import en from '../../../i18n/en.json';
import fr from '../../../i18n/fr.json';
import { JourneyStore } from '../core/journey-store';
import type { IdfLine, IdfStation, NationalStation } from '../core/models';
import { regionGridFixture, tripFixture } from '../core/trip-fixtures';
import { TripDialog } from './trip-dialog';

const BASE = '/api/apps/railhunter';

const NATIONAL_STATIONS: NationalStation[] = [
  {
    id: 'paris',
    name: 'Paris Gare de Lyon',
    lon: 2.37,
    lat: 48.84,
    aliases: [],
    commune: 'Paris',
    ridership: 1,
    region: 'IDF',
    services: ['TGV:SE-MED', 'TER:RFN-1'],
  },
  {
    id: 'lyon',
    name: 'Lyon Part Dieu',
    lon: 4.85,
    lat: 45.76,
    aliases: [],
    commune: 'Lyon',
    ridership: 1,
    region: 'IDF',
    services: ['TGV:SE-MED', 'TER:RFN-2'],
  },
  {
    id: 'valence',
    name: 'Valence',
    lon: 4.89,
    lat: 44.93,
    aliases: [],
    commune: 'Valence',
    ridership: 1,
    region: 'IDF',
    services: ['TER:RFN-2'],
  },
];

const IDF_STATIONS: IdfStation[] = [
  {
    id: 'chd',
    name: 'Châtelet',
    lon: 2.34,
    lat: 48.85,
    commune: 'Paris',
    lines: ['M1', 'RER A'],
    modes: ['METRO', 'RER'],
  },
  {
    id: 'nation',
    name: 'Nation',
    lon: 2.39,
    lat: 48.84,
    commune: 'Paris',
    lines: ['RER A'],
    modes: ['RER'],
  },
  {
    id: 'bastille',
    name: 'Bastille',
    lon: 2.36,
    lat: 48.85,
    commune: 'Paris',
    lines: ['M1'],
    modes: ['METRO'],
  },
];

const IDF_LINES: IdfLine[] = [
  {
    code: 'M1',
    name: 'Métro 1',
    shortName: '1',
    mode: 'METRO',
    color: '#FFCD00',
    textColor: '#000000',
  },
  {
    code: 'RER A',
    name: 'RER A',
    shortName: 'A',
    mode: 'RER',
    color: '#E11D48',
    textColor: '#ffffff',
  },
];

describe('TripDialog', () => {
  let fixture: ComponentFixture<TripDialog>;
  let store: JourneyStore;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [TripDialog],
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
    store.load();
    http.expectOne(`${BASE}/trips`).flush([]);
    http.expectOne(`${BASE}/network/national/stations`).flush(NATIONAL_STATIONS);
    http.expectOne(`${BASE}/network/idf/stations`).flush(IDF_STATIONS);
    http.expectOne(`${BASE}/network/idf/lines`).flush(IDF_LINES);
    http.expectOne(`${BASE}/network/regions`).flush(regionGridFixture());

    fixture = TestBed.createComponent(TripDialog);
  });

  afterEach(() => http.verify());

  function openDialog(trip: ReturnType<typeof tripFixture> | null = null): void {
    fixture.componentRef.setInput('trip', trip);
    fixture.componentInstance.open.set(true);
    fixture.detectChanges();
  }

  function stationInputs(): HTMLInputElement[] {
    return Array.from(fixture.nativeElement.querySelectorAll('rh-station-field input'));
  }

  function pickStation(index: number, name: string): void {
    const input = stationInputs()[index];
    input.value = name.slice(0, 4);
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    const options = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('rh-station-field [role="option"]'),
    ) as HTMLElement[];
    const option = options.find((o) => o.textContent?.trim() === name);
    if (!option) throw new Error(`option ${name} not found`);
    option.click();
    fixture.detectChanges();
  }

  function selectValue(index: number, value: string): void {
    const select = (fixture.nativeElement as HTMLElement).querySelectorAll('select')[
      index
    ] as HTMLSelectElement;
    select.value = value;
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
  }

  function submit(): void {
    const form = (fixture.nativeElement as HTMLElement).querySelector('form');
    if (form === null) throw new Error('the dialog has no form');
    form.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
  }

  it('creates a national journey through the type, departure then arrival flow', () => {
    openDialog();

    pickStation(0, 'Paris Gare de Lyon');
    pickStation(1, 'Lyon Part Dieu');

    const date = fixture.nativeElement.querySelector('input[type="date"]') as HTMLInputElement;
    date.value = '2026-03-14';
    date.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    submit();
    const request = http.expectOne(`${BASE}/trips`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      network: 'NATIONAL',
      fromId: 'paris',
      toId: 'lyon',
      trainType: 'TGV',
      lineCode: null,
      date: '2026-03-14',
    });
    request.flush(tripFixture({ id: 'new' }));
    fixture.detectChanges();

    expect(fixture.componentInstance.open()).toBe(false);
    expect(store.networkTrips().map((t) => t.id)).toEqual(['new']);
  });

  it('limits the arrivals to the stations sharing a direct service of the type', () => {
    openDialog();
    selectValue(0, 'TER');

    pickStation(0, 'Lyon Part Dieu');
    const input = stationInputs()[1];
    input.value = '';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    const options = Array.from(
      host.querySelectorAll<HTMLElement>('rh-station-field [role="option"]'),
    ).map((o) => o.textContent?.trim());
    expect(options).toEqual(['Valence']);
  });

  it('clears the downstream choices when an upstream one no longer fits', () => {
    openDialog();
    pickStation(0, 'Paris Gare de Lyon');
    pickStation(1, 'Lyon Part Dieu');

    selectValue(0, 'NIGHT_TRAIN');
    fixture.detectChanges();

    expect(stationInputs()[0].value).toBe('');
    expect(fixture.nativeElement.textContent).toContain('Choose a departure station first');
  });

  it('shows the translated refusal inside the dialog when the server refuses', () => {
    openDialog();
    pickStation(0, 'Paris Gare de Lyon');
    pickStation(1, 'Lyon Part Dieu');

    submit();
    http
      .expectOne(`${BASE}/trips`)
      .flush({ reason: 'NO_DIRECT_SERVICE' }, { status: 422, statusText: 'Unprocessable' });
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain(
      'No direct train of this kind links these two stations.',
    );
    expect(fixture.componentInstance.open()).toBe(true);
  });

  it('creates an Ile-de-France journey through mode, line, then stations', () => {
    store.network.set('IDF');
    openDialog();

    selectValue(0, 'METRO');
    selectValue(1, 'M1');
    pickStation(0, 'Châtelet');
    pickStation(1, 'Bastille');

    submit();
    const request = http.expectOne(`${BASE}/trips`);
    expect(request.request.body).toEqual({
      network: 'IDF',
      fromId: 'chd',
      toId: 'bastille',
      trainType: 'METRO',
      lineCode: 'M1',
      date: null,
    });
    request.flush(tripFixture({ id: 'idf-1', network: 'IDF', trainType: 'METRO', lineCode: 'M1' }));
    fixture.detectChanges();
    expect(fixture.componentInstance.open()).toBe(false);
  });

  it('edits an existing journey with its values preselected and updates it', () => {
    openDialog(
      tripFixture({
        id: 'trip-9',
        network: 'IDF',
        trainType: 'RER',
        lineCode: 'RER A',
        fromId: 'chd',
        fromName: 'Châtelet',
        toId: 'nation',
        toName: 'Nation',
        date: '2026-02-01',
      }),
    );

    expect(stationInputs()[0].value).toBe('Châtelet');
    expect(stationInputs()[1].value).toBe('Nation');

    submit();
    const request = http.expectOne(`${BASE}/trips/trip-9`);
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({
      network: 'IDF',
      fromId: 'chd',
      toId: 'nation',
      trainType: 'RER',
      lineCode: 'RER A',
      date: '2026-02-01',
    });
    request.flush(tripFixture({ id: 'trip-9' }));
    fixture.detectChanges();
    expect(fixture.componentInstance.open()).toBe(false);
  });
});
