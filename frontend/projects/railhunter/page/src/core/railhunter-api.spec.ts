import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { RailhunterApi } from './railhunter-api';

describe('RailhunterApi', () => {
  let api: RailhunterApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(RailhunterApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('replaces a journey with a PUT on its identifier', () => {
    const request = { network: 'NATIONAL', fromId: 'a', toId: 'b', trainType: 'TER' } as const;
    api.updateTrip('trip-1', request).subscribe();

    const call = http.expectOne('/api/apps/railhunter/trips/trip-1');
    expect(call.request.method).toBe('PUT');
    expect(call.request.body).toEqual(request);
    call.flush({});
  });

  it('reads the regions of the network as a grid', () => {
    api.regions().subscribe();

    const call = http.expectOne('/api/apps/railhunter/network/regions');
    expect(call.request.method).toBe('GET');
    call.flush({});
  });

  it('reads the tracks of a network under its lower-case name', () => {
    api.tracks('IDF').subscribe();

    http.expectOne('/api/apps/railhunter/network/idf/tracks').flush({ features: [] });
  });

  it('asks for the leaderboard of one network', () => {
    api.leaderboard('IDF').subscribe();

    http.expectOne('/api/apps/railhunter/leaderboard?network=IDF').flush({});
  });
});
