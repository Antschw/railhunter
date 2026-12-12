import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';

import { PingResponse, RailhunterApi } from './railhunter-api';

describe('RailhunterApi', () => {
  it('sends a GET to the railhunter ping endpoint and returns the typed response', () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const api = TestBed.inject(RailhunterApi);
    const http = TestBed.inject(HttpTestingController);

    let result: PingResponse | undefined;
    api.ping().subscribe((response) => (result = response));

    const req = http.expectOne('/api/apps/railhunter/ping');
    expect(req.request.method).toBe('GET');
    req.flush({ userId: 'user-1', version: '0.1.0' });

    expect(result).toEqual({ userId: 'user-1', version: '0.1.0' });
    http.verify();
  });
});
