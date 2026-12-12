import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { TrackCache } from './track-cache';

const URL = '/api/apps/railhunter/network';

describe('TrackCache', () => {
  let cache: TrackCache;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    cache = TestBed.inject(TrackCache);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('asks the server once per network, whoever asks', () => {
    const received: number[] = [];
    cache.tracks('NATIONAL').subscribe((tracks) => received.push(tracks.features.length));
    cache.tracks('NATIONAL').subscribe((tracks) => received.push(tracks.features.length));
    http.expectOne(`${URL}/national/tracks`).flush({ type: 'FeatureCollection', features: [] });

    cache.tracks('NATIONAL').subscribe((tracks) => received.push(tracks.features.length));
    cache.tracks('IDF').subscribe();
    http.expectOne(`${URL}/idf/tracks`).flush({ type: 'FeatureCollection', features: [] });

    expect(received).toEqual([0, 0, 0]);
  });

  it('asks again after a failure', () => {
    let failed = false;
    cache.tracks('IDF').subscribe({ error: () => (failed = true) });
    http.expectOne(`${URL}/idf/tracks`).flush('', { status: 500, statusText: 'Error' });
    expect(failed).toBe(true);

    cache.tracks('IDF').subscribe();
    http.expectOne(`${URL}/idf/tracks`).flush({ type: 'FeatureCollection', features: [] });
  });
});
