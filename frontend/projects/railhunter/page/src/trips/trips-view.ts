import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  linkedSignal,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import {
  Button,
  EmptyState,
  Modal,
  Select,
  TextField,
  type SelectOption,
} from '@antschw/schwager-ui';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { map } from 'rxjs';

import { JourneyStore } from '../core/journey-store';
import { formatKm } from '../core/format';
import { IDF_TRAIN_TYPES, NATIONAL_TRAIN_TYPES, type Trip } from '../core/models';
import { TripCard } from './trip-card';
import { TripDialog } from './trip-dialog';
import { filterTrips, sortTrips, type TripSort } from './trip-rules';

const ALL_TYPES = 'ALL';
const SORTS: readonly TripSort[] = ['date', 'distance', 'name'];

/**
 * The journeys of the current network: a header with their count and total distance, a search, a
 * train type filter and a sort, then the list itself. Opens the creation dialog when the address
 * carries `?add=1`, then removes that parameter so other views can link to it.
 */
@Component({
  selector: 'rh-trips-view',
  host: { class: 'flex h-full flex-col overflow-y-auto bg-surface' },
  imports: [Button, EmptyState, Modal, Select, TextField, TranslocoPipe, TripCard, TripDialog],
  template: `
    <header
      class="flex flex-wrap items-end justify-between gap-4 border-b border-border px-4 py-5 sm:px-8"
    >
      <div>
        <h1 class="text-xl font-semibold text-content">
          {{ 'railhunter.trips.title' | transloco }}
        </h1>
        <p class="mt-1 text-sm text-content-muted">
          {{ summaryKey() | transloco: summaryParams() }}
        </p>
      </div>
      <sw-button variant="primary" glyph="+" (pressed)="openCreate()">{{
        'railhunter.trips.add' | transloco
      }}</sw-button>
    </header>

    <div class="flex flex-wrap items-end gap-x-6 gap-y-3 border-b border-border px-4 py-4 sm:px-8">
      <sw-text-field
        class="w-full sm:w-72"
        type="search"
        [label]="'railhunter.trips.searchLabel' | transloco"
        [placeholder]="'railhunter.trips.searchPlaceholder' | transloco"
        [(value)]="query"
      />
      <sw-select
        [label]="'railhunter.trips.filterType' | transloco"
        [options]="typeOptions()"
        [value]="typeFilter()"
        (valueChange)="typeFilter.set($event)"
      />
      <sw-select
        [label]="'railhunter.trips.sortBy' | transloco"
        [options]="sortOptions"
        [value]="sort()"
        (valueChange)="onSortChange($event)"
      />
    </div>

    @if (store.networkTrips().length === 0) {
      <sw-empty-state
        class="m-4 sm:m-8"
        [title]="'railhunter.trips.emptyTitle' | transloco"
        [message]="'railhunter.trips.emptyMessage' | transloco"
      >
        <sw-button empty-state-action variant="primary" glyph="+" (pressed)="openCreate()">{{
          'railhunter.trips.add' | transloco
        }}</sw-button>
      </sw-empty-state>
    } @else if (visibleTrips().length === 0) {
      <sw-empty-state
        class="m-4 sm:m-8"
        [title]="'railhunter.trips.noMatchTitle' | transloco"
        [message]="'railhunter.trips.noMatchMessage' | transloco"
      >
        <sw-button empty-state-action variant="secondary" (pressed)="clearFilters()">{{
          'railhunter.trips.clearFilters' | transloco
        }}</sw-button>
      </sw-empty-state>
    } @else {
      <ul class="divide-y divide-border px-4 sm:px-8">
        @for (trip of visibleTrips(); track trip.id) {
          <li>
            <rh-trip-card [trip]="trip" (edit)="openEdit($event)" (delete)="askDelete($event)" />
          </li>
        }
      </ul>
    }

    <rh-trip-dialog [(open)]="dialogOpen" [trip]="editingTrip()" />

    <sw-modal
      [open]="deleteTarget() !== null"
      [title]="'railhunter.trips.deleteTitle' | transloco"
      (openChange)="onDeleteModalChange($event)"
    >
      <p class="text-sm text-content-muted">
        {{ 'railhunter.trips.deleteMessage' | transloco: deleteParams() }}
      </p>
      <div modal-footer class="mt-4 flex justify-end gap-2 border-t border-border pt-4">
        <sw-button
          variant="secondary"
          type="button"
          [disabled]="deleting()"
          (pressed)="deleteTarget.set(null)"
        >
          {{ 'railhunter.trips.cancel' | transloco }}
        </sw-button>
        <sw-button
          variant="danger"
          type="button"
          [loading]="deleting()"
          (pressed)="confirmDelete()"
        >
          {{ 'railhunter.trips.confirmDelete' | transloco }}
        </sw-button>
      </div>
    </sw-modal>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TripsView {
  protected readonly store = inject(JourneyStore);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly transloco = inject(TranslocoService);

  private readonly langChanges = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang(),
  });
  private readonly addParam = toSignal(
    this.route.queryParamMap.pipe(map((params) => params.get('add'))),
    { initialValue: null },
  );

  protected readonly lang = computed(() => {
    this.langChanges();
    return this.transloco.getActiveLang();
  });

  protected readonly query = signal('');
  /** Back to every type when the network changes: the types of one do not exist on the other. */
  protected readonly typeFilter = linkedSignal({
    source: this.store.network,
    computation: () => ALL_TYPES,
  });
  protected readonly sort = signal<TripSort>('date');

  protected readonly dialogOpen = signal(false);
  protected readonly editingTrip = signal<Trip | null>(null);
  protected readonly deleteTarget = signal<Trip | null>(null);
  protected readonly deleting = signal(false);

  protected readonly visibleTrips = computed(() =>
    sortTrips(
      filterTrips(this.store.networkTrips(), this.query(), this.typeFilterValue()),
      this.sort(),
      this.lang(),
    ),
  );

  protected readonly totalKm = computed(() =>
    this.store.networkTrips().reduce((sum, trip) => sum + trip.distanceKm, 0),
  );
  protected readonly summaryKey = computed(() => {
    const count = this.store.networkTrips().length;
    if (count === 0) return 'railhunter.trips.summaryZero';
    return count === 1 ? 'railhunter.trips.summaryOne' : 'railhunter.trips.summaryMany';
  });
  protected readonly summaryParams = computed(() => ({
    count: this.store.networkTrips().length,
    distance: formatKm(this.totalKm(), this.lang()),
  }));

  protected readonly typeOptions = computed<readonly SelectOption[]>(() => {
    const types = this.store.network() === 'IDF' ? IDF_TRAIN_TYPES : NATIONAL_TRAIN_TYPES;
    return [
      { value: ALL_TYPES, labelKey: 'railhunter.trips.allTypes' },
      ...types.map((type) => ({ value: type, labelKey: `railhunter.trainTypes.${type}` })),
    ];
  });

  protected readonly sortOptions: readonly SelectOption[] = [
    { value: 'date', labelKey: 'railhunter.trips.sortDate' },
    { value: 'distance', labelKey: 'railhunter.trips.sortDistance' },
    { value: 'name', labelKey: 'railhunter.trips.sortName' },
  ];

  protected readonly deleteParams = computed(() => {
    const trip = this.deleteTarget();
    return { from: trip?.fromName ?? '', to: trip?.toName ?? '' };
  });

  constructor() {
    effect(() => {
      if (this.addParam() === '1') {
        this.openCreate();
        void this.router.navigate([], {
          relativeTo: this.route,
          queryParams: { add: null },
          queryParamsHandling: 'merge',
        });
      }
    });
  }

  protected openCreate(): void {
    this.editingTrip.set(null);
    this.dialogOpen.set(true);
  }

  protected openEdit(trip: Trip): void {
    this.editingTrip.set(trip);
    this.dialogOpen.set(true);
  }

  protected askDelete(trip: Trip): void {
    this.deleteTarget.set(trip);
  }

  protected onDeleteModalChange(open: boolean): void {
    if (!open) this.deleteTarget.set(null);
  }

  protected confirmDelete(): void {
    const target = this.deleteTarget();
    if (target === null) return;
    this.deleting.set(true);
    this.store
      .remove(target.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.deleting.set(false);
          this.deleteTarget.set(null);
        },
        error: () => {
          this.deleting.set(false);
          this.deleteTarget.set(null);
        },
      });
  }

  protected clearFilters(): void {
    this.query.set('');
    this.typeFilter.set(ALL_TYPES);
  }

  protected onSortChange(value: string): void {
    const sort = SORTS.find((candidate) => candidate === value);
    if (sort !== undefined) this.sort.set(sort);
  }

  private typeFilterValue(): string | null {
    const filter = this.typeFilter();
    return filter === ALL_TYPES ? null : filter;
  }
}
