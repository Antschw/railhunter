import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { silentErrorContext } from '@antschw/schwager-app-api';
import type { FeatureCollection, LineString } from 'geojson';
import { Observable } from 'rxjs';

import type {
  Comparison,
  IdfLine,
  IdfStation,
  Leaderboard,
  NationalStation,
  Network,
  RegionGridData,
  Trip,
  TripRequest,
} from './models';

const BASE_URL = '/api/apps/railhunter';

/** Typed client of the RailHunter backend, under the hub's same-origin prefix. */
@Injectable({ providedIn: 'root' })
export class RailhunterApi {
  private readonly http = inject(HttpClient);

  /** Journeys of the signed-in account on both networks, the most recent first. */
  trips(): Observable<Trip[]> {
    return this.http.get<Trip[]>(`${BASE_URL}/trips`);
  }

  /** Records a journey; the dialog shows a refusal itself, so the host stays silent. */
  createTrip(request: TripRequest): Observable<Trip> {
    return this.http.post<Trip>(`${BASE_URL}/trips`, request, { context: silentErrorContext() });
  }

  /** Replaces a journey; the dialog shows a refusal itself, so the host stays silent. */
  updateTrip(id: string, request: TripRequest): Observable<Trip> {
    return this.http.put<Trip>(`${BASE_URL}/trips/${encodeURIComponent(id)}`, request, {
      context: silentErrorContext(),
    });
  }

  deleteTrip(id: string): Observable<void> {
    return this.http.delete<void>(`${BASE_URL}/trips/${encodeURIComponent(id)}`);
  }

  nationalStations(): Observable<NationalStation[]> {
    return this.http.get<NationalStation[]>(`${BASE_URL}/network/national/stations`);
  }

  idfStations(): Observable<IdfStation[]> {
    return this.http.get<IdfStation[]>(`${BASE_URL}/network/idf/stations`);
  }

  idfLines(): Observable<IdfLine[]> {
    return this.http.get<IdfLine[]>(`${BASE_URL}/network/idf/lines`);
  }

  /** Regions of metropolitan France, as a grid. Cached. */
  regions(): Observable<RegionGridData> {
    return this.http.get<RegionGridData>(`${BASE_URL}/network/regions`);
  }

  /** Tracks of a network, as lines. */
  tracks(network: Network): Observable<FeatureCollection<LineString>> {
    return this.http.get<FeatureCollection<LineString>>(
      `${BASE_URL}/network/${network.toLowerCase()}/tracks`,
    );
  }

  leaderboard(network: Network): Observable<Leaderboard> {
    return this.http.get<Leaderboard>(`${BASE_URL}/leaderboard`, { params: { network } });
  }

  comparison(userId: string, network: Network): Observable<Comparison> {
    return this.http.get<Comparison>(
      `${BASE_URL}/leaderboard/${encodeURIComponent(userId)}/comparison`,
      { params: { network } },
    );
  }
}
