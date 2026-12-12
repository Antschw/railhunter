import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, forkJoin, tap } from 'rxjs';

import type { IdfLine, IdfStation, NationalStation, Network, Trip, TripRequest } from './models';
import { RailhunterApi } from './railhunter-api';
import { RegionGrid } from './region-grid';

/**
 * The journeys and the railway reference data every view of the application shares.
 *
 * Provided by the page and not in root: leaving the application forgets the journeys, so the next account
 * to sign in on the same tab never sees them.
 */
@Injectable()
export class JourneyStore {
  private readonly api = inject(RailhunterApi);

  private readonly allTrips = signal<readonly Trip[]>([]);
  private readonly national = signal<readonly NationalStation[]>([]);
  private readonly idf = signal<readonly IdfStation[]>([]);
  private readonly lines = signal<readonly IdfLine[]>([]);
  private readonly grid = signal<RegionGrid | null>(null);
  private readonly status = signal<'idle' | 'loading' | 'ready' | 'failed'>('idle');

  /** The network every view currently shows. */
  readonly network = signal<Network>('NATIONAL');
  /** The journey highlighted on the map and in the list. */
  readonly selectedTripId = signal<string | null>(null);

  /** Journeys on both networks, the most recent first and the undated ones last. */
  readonly trips = this.allTrips.asReadonly();
  /** Journeys on the current network, in the same order. */
  readonly networkTrips = computed(() =>
    this.allTrips().filter((trip) => trip.network === this.network()),
  );
  readonly nationalStations = this.national.asReadonly();
  readonly idfStations = this.idf.asReadonly();
  readonly idfLines = this.lines.asReadonly();
  /** The regions of metropolitan France as a grid, once loaded. */
  readonly regionGrid = this.grid.asReadonly();
  readonly loading = computed(() => this.status() === 'loading');
  readonly ready = computed(() => this.status() === 'ready');
  readonly failed = computed(() => this.status() === 'failed');

  private readonly linesByCode = computed(
    () => new Map(this.lines().map((line) => [line.code, line])),
  );

  /** Loads the journeys and the reference data; does nothing while it is under way or done. */
  load(): void {
    if (this.status() === 'loading' || this.status() === 'ready') return;
    this.status.set('loading');
    forkJoin({
      trips: this.api.trips(),
      national: this.api.nationalStations(),
      idf: this.api.idfStations(),
      lines: this.api.idfLines(),
      regions: this.api.regions(),
    }).subscribe({
      next: ({ trips, national, idf, lines, regions }) => {
        this.allTrips.set(trips);
        this.national.set(national);
        this.idf.set(idf);
        this.lines.set(lines);
        this.grid.set(new RegionGrid(regions));
        this.status.set('ready');
      },
      error: () => this.status.set('failed'),
    });
  }

  /** The line carrying this code, with its official colours. */
  line(code: string | null): IdfLine | undefined {
    return code === null ? undefined : this.linesByCode().get(code);
  }

  create(request: TripRequest): Observable<Trip> {
    return this.api
      .createTrip(request)
      .pipe(tap((trip) => this.allTrips.update((trips) => sorted([...trips, trip]))));
  }

  update(id: string, request: TripRequest): Observable<Trip> {
    return this.api
      .updateTrip(id, request)
      .pipe(
        tap((trip) =>
          this.allTrips.update((trips) => sorted(trips.map((old) => (old.id === id ? trip : old)))),
        ),
      );
  }

  remove(id: string): Observable<void> {
    return this.api.deleteTrip(id).pipe(
      tap(() => {
        this.allTrips.update((trips) => trips.filter((trip) => trip.id !== id));
        if (this.selectedTripId() === id) this.selectedTripId.set(null);
      }),
    );
  }
}

/** The order of the server: most recent first, undated last, then the latest recorded first. */
function sorted(trips: readonly Trip[]): readonly Trip[] {
  return [...trips].sort(
    (a, b) => (b.date ?? '').localeCompare(a.date ?? '') || b.createdAt.localeCompare(a.createdAt),
  );
}
