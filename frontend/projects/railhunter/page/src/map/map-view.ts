import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  type ElementRef,
  afterNextRender,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { HOST_THEME } from '@antschw/schwager-app-api';
import { Button, EmptyState, IconButton, Spinner } from '@antschw/schwager-ui';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';

import { formatDay, formatKm } from '../core/format';
import { JourneyStore } from '../core/journey-store';
import type { Trip } from '../core/models';
import { TRAIN_COLORS } from '../core/train-colors';
import {
  EMPTY_TRACKS,
  journeyCollection,
  legendTypes,
  networkBounds,
  pathBounds,
  stationCollection,
  totalKm,
} from './map-data';
import { RAIL_MAP, type RailMapController } from './rail-map';
import { TrackCache } from './track-cache';

/** How close a map can zoom on one journey, by network: a whole city fits in the second. */
const MAX_JOURNEY_ZOOM = { NATIONAL: 10, IDF: 14 } as const;

/**
 * The journeys of the current network drawn over the railway map.
 *
 * @remarks Fills its host, which the page positions. The map itself lives in `rail-map.ts`.
 */
@Component({
  selector: 'rh-map-view',
  host: { class: 'block overflow-hidden bg-surface-sunken' },
  imports: [Button, EmptyState, IconButton, Spinner, TranslocoPipe],
  template: `
    <div
      #canvas
      class="h-full w-full"
      role="region"
      [attr.aria-label]="'railhunter.map.label' | transloco"
    ></div>

    @if (failed()) {
      <div class="absolute inset-0 flex items-center justify-center bg-surface p-6">
        <sw-empty-state
          glyph="×"
          [title]="'railhunter.map.unavailable' | transloco"
          [message]="'railhunter.map.unavailableHint' | transloco"
        />
      </div>
    } @else {
      @if (!controller()) {
        <div class="absolute inset-0 flex items-center justify-center bg-surface-sunken">
          <sw-spinner [label]="'railhunter.map.loading' | transloco" />
        </div>
      }

      <aside
        class="absolute left-3 right-14 top-3 border border-border bg-surface p-4 text-content sm:right-auto sm:w-80"
      >
        @if (details(); as selected) {
          <div class="flex items-start justify-between gap-3">
            <h2 class="text-xs font-medium uppercase tracking-wide text-content-muted">
              {{ 'railhunter.map.selected' | transloco }}
            </h2>
            <sw-icon-button
              size="sm"
              glyph="×"
              [label]="'railhunter.map.close' | transloco"
              (pressed)="clear()"
            />
          </div>
          <dl class="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
            <dt class="text-content-muted">{{ 'railhunter.map.from' | transloco }}</dt>
            <dd class="min-w-0 break-words">{{ selected.trip.fromName }}</dd>
            <dt class="text-content-muted">{{ 'railhunter.map.to' | transloco }}</dt>
            <dd class="min-w-0 break-words">{{ selected.trip.toName }}</dd>
            <dt class="text-content-muted">{{ 'railhunter.map.date' | transloco }}</dt>
            <dd>{{ selected.date ?? ('railhunter.map.undated' | transloco) }}</dd>
            <dt class="text-content-muted">{{ 'railhunter.map.distance' | transloco }}</dt>
            <dd>{{ selected.distance }}</dd>
            <dt class="text-content-muted">{{ 'railhunter.map.type' | transloco }}</dt>
            <dd class="flex items-center gap-2">
              <span
                class="inline-block size-2.5 shrink-0"
                aria-hidden="true"
                [style.background-color]="selected.color"
              ></span>
              {{ 'railhunter.trainTypes.' + selected.trip.trainType | transloco }}
            </dd>
          </dl>
        } @else {
          <h2 class="text-xs font-medium uppercase tracking-wide text-content-muted">
            {{ 'railhunter.map.summary' | transloco }}
          </h2>
          <dl class="mt-3 flex gap-8 text-sm">
            <div>
              <dt class="text-content-muted">{{ 'railhunter.map.journeys' | transloco }}</dt>
              <dd class="text-lg">{{ summary().count }}</dd>
            </div>
            <div>
              <dt class="text-content-muted">{{ 'railhunter.map.distance' | transloco }}</dt>
              <dd class="text-lg">{{ summary().distance }}</dd>
            </div>
          </dl>
          <sw-button class="mt-4 block" variant="secondary" size="sm" (pressed)="add()">{{
            'railhunter.map.add' | transloco
          }}</sw-button>
        }
      </aside>

      @if (legend().length > 0) {
        <section
          class="absolute bottom-3 left-3 border border-border bg-surface px-3 py-2 text-xs text-content"
          [attr.aria-label]="'railhunter.map.legend' | transloco"
        >
          <ul class="flex flex-col gap-1">
            @for (entry of legend(); track entry.type) {
              <li class="flex items-center gap-2">
                <span
                  class="inline-block size-2.5 shrink-0"
                  aria-hidden="true"
                  [style.background-color]="entry.color"
                ></span>
                {{ 'railhunter.trainTypes.' + entry.type | transloco }}
              </li>
            }
          </ul>
        </section>
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MapView {
  private readonly store = inject(JourneyStore);
  private readonly trackCache = inject(TrackCache);
  private readonly createMap = inject(RAIL_MAP);
  private readonly theme = inject(HOST_THEME);
  private readonly transloco = inject(TranslocoService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);

  private readonly canvas = viewChild.required<ElementRef<HTMLElement>>('canvas');

  protected readonly controller = signal<RailMapController | null>(null);
  protected readonly failed = signal(false);

  private destroyed = false;
  /** What the last fit looked at, to tell a new network from a cleared selection. */
  private fitted: { readonly network: string; readonly tripId: string | null } | null = null;

  private readonly language = toSignal(this.transloco.langChanges$);
  private readonly lang = computed(() => {
    this.language();
    return this.transloco.getActiveLang();
  });

  private readonly colorOf = (trip: Trip): string =>
    this.store.line(trip.lineCode)?.color ?? TRAIN_COLORS[trip.trainType];

  private readonly locations = computed(() => {
    const idf = this.store.network() === 'IDF';
    const stations = idf ? this.store.idfStations() : this.store.nationalStations();
    return new Map(stations.map((station) => [station.id, station]));
  });

  private readonly journeys = computed(() =>
    journeyCollection(this.store.networkTrips(), this.colorOf),
  );

  private readonly selectedTrip = computed(() => {
    const id = this.store.selectedTripId();
    return this.store.networkTrips().find((trip) => trip.id === id) ?? null;
  });

  private readonly selectedJourney = computed(() => {
    const trip = this.selectedTrip();
    return journeyCollection(trip ? [trip] : [], this.colorOf);
  });

  private readonly stations = computed(() =>
    stationCollection(this.store.networkTrips(), this.locations(), this.colorOf),
  );

  protected readonly details = computed(() => {
    const trip = this.selectedTrip();
    if (!trip) return null;
    const lang = this.lang();
    return {
      trip,
      color: this.colorOf(trip),
      date: trip.date === null ? null : formatDay(trip.date, lang),
      distance: formatKm(trip.distanceKm, lang),
    };
  });

  protected readonly summary = computed(() => {
    const trips = this.store.networkTrips();
    return { count: trips.length, distance: formatKm(totalKm(trips), this.lang()) };
  });

  protected readonly legend = computed(() =>
    legendTypes(this.store.networkTrips()).map((type) => ({ type, color: TRAIN_COLORS[type] })),
  );

  constructor() {
    afterNextRender(() => this.start());
    this.destroyRef.onDestroy(() => {
      this.destroyed = true;
      this.controller()?.destroy();
    });

    effect(() => {
      this.controller()?.setJourneys(this.journeys(), this.selectedJourney(), this.stations());
    });

    effect((onCleanup) => {
      const controller = this.controller();
      if (!controller) return;
      controller.setTracks(EMPTY_TRACKS);
      const subscription = this.trackCache
        .tracks(this.store.network())
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (tracks) => controller.setTracks(tracks),
          // The host already tells the traveller about the failed request; the map works without tracks.
          error: () => undefined,
        });
      onCleanup(() => subscription.unsubscribe());
    });

    effect(() => {
      this.controller()?.setTheme(this.theme.resolved());
    });

    effect(() => this.fit());
  }

  protected clear(): void {
    this.store.selectedTripId.set(null);
  }

  protected add(): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { view: 'trips', add: 1 },
      queryParamsHandling: 'merge',
    });
  }

  private start(): void {
    this.createMap({
      container: this.canvas().nativeElement,
      theme: this.theme.resolved(),
      bounds: networkBounds(this.store.network()),
      onSelect: (tripId) => this.store.selectedTripId.set(tripId),
    }).then(
      (controller) => {
        if (this.destroyed) controller.destroy();
        else this.controller.set(controller);
      },
      () => {
        if (!this.destroyed) this.failed.set(true);
      },
    );
  }

  /**
   * Looks at the selected journey, or at the whole network when it changes.
   *
   * @remarks Clearing the selection leaves the view where it is: only a new network recentres it.
   */
  private fit(): void {
    const controller = this.controller();
    if (!controller) return;
    const network = this.store.network();
    const id = this.store.selectedTripId();
    const trip = untracked(() => this.store.networkTrips().find((item) => item.id === id));

    const previous = this.fitted;
    this.fitted = { network, tripId: trip?.id ?? null };
    const animate = previous !== null;
    const journey = trip && pathBounds(trip.path);
    if (journey) {
      controller.fitBounds(journey, { animate, maxZoom: MAX_JOURNEY_ZOOM[network] });
    } else if (previous === null || previous.network !== network) {
      controller.fitBounds(networkBounds(network), { animate });
    }
  }
}
