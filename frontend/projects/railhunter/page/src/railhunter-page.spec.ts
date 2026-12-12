import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { provideHostTesting, provideTranslocoTesting } from '@antschw/schwager-app-api/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import en from '../../i18n/en.json';
import fr from '../../i18n/fr.json';
import { regionGridFixture } from './core/trip-fixtures';
import { RailhunterPage } from './railhunter-page';

const BASE = '/api/apps/railhunter';

describe('RailhunterPage', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'apps/railhunter', component: RailhunterPage }]),
        provideHostTesting({}),
        provideTranslocoTesting({ 'railhunter/en': en, 'railhunter/fr': fr }),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  async function open(url: string): Promise<ComponentFixture<unknown>> {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url);
    return harness.fixture;
  }

  function answer(): void {
    for (const path of ['trips', 'network/national/stations', 'network/idf/stations'])
      http.expectOne(`${BASE}/${path}`).flush([]);
    http.expectOne(`${BASE}/network/idf/lines`).flush([]);
    http.expectOne(`${BASE}/network/regions`).flush(regionGridFixture());
  }

  it('opens the view named in the address once everything is loaded', async () => {
    const fixture = await open('/apps/railhunter?view=stats');
    const page = fixture.nativeElement as HTMLElement;
    expect(page.querySelector('sw-spinner')).not.toBeNull();

    answer();
    fixture.detectChanges();

    expect(page.querySelector('rh-stats-view')).not.toBeNull();
    http.verify();
  });

  it('falls back to the map for an unknown view', async () => {
    const fixture = await open('/apps/railhunter?view=nowhere');
    answer();
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).querySelector('rh-map-view')).not.toBeNull();
  });

  it('offers to try again when loading fails', async () => {
    const fixture = await open('/apps/railhunter');
    http.expectOne(`${BASE}/trips`).flush('', { status: 500, statusText: 'Error' });
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Try again');
  });
});
