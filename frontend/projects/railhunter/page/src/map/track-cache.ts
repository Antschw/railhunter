import { Injectable, inject } from '@angular/core';
import { Observable, catchError, shareReplay, throwError } from 'rxjs';

import type { Network } from '../core/models';
import { RailhunterApi } from '../core/railhunter-api';
import type { TrackCollection } from './map-data';

/**
 * The tracks of each network, fetched once and kept.
 *
 * Tracks are the same for every traveller, so they outlive the page; a failed request is forgotten so that the
 * next visit asks again.
 */
@Injectable({ providedIn: 'root' })
export class TrackCache {
  private readonly api = inject(RailhunterApi);
  private readonly networks = new Map<Network, Observable<TrackCollection>>();

  tracks(network: Network): Observable<TrackCollection> {
    let tracks = this.networks.get(network);
    if (!tracks) {
      tracks = this.api.tracks(network).pipe(
        catchError((error: unknown) => {
          this.networks.delete(network);
          return throwError(() => error);
        }),
        shareReplay({ bufferSize: 1, refCount: false }),
      );
      this.networks.set(network, tracks);
    }
    return tracks;
  }
}
