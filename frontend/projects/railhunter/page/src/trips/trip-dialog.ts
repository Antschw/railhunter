import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  model,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Button, IconButton, Modal, Select, type SelectOption } from '@antschw/schwager-ui';
import { TranslocoPipe } from '@jsverse/transloco';

import { JourneyStore } from '../core/journey-store';
import { today } from '../core/format';
import {
  IDF_TRAIN_TYPES,
  NATIONAL_TRAIN_TYPES,
  type IdfStation,
  type NationalStation,
  type TrainType,
  type Trip,
  type TripRequest,
} from '../core/models';
import { StationField } from './station-field';
import {
  hasServiceOfType,
  isOnLine,
  linesOfMode,
  reachableFrom,
  refusalKey,
  sharesServiceOfType,
  stationsOfLine,
  stationsWithService,
} from './trip-rules';

/**
 * The creation and edition of a journey in a modal, on both networks. National: the train type,
 * then the departure among the stations it serves, then the arrival among the stations sharing a
 * direct service with the departure. Ile-de-France: the mode, the line of that mode, then both
 * stations of the line. Changing an upstream choice clears the downstream ones that no longer fit.
 */
@Component({
  selector: 'rh-trip-dialog',
  imports: [Button, IconButton, Modal, Select, StationField, TranslocoPipe],
  template: `
    <sw-modal [(open)]="open" [title]="titleKey() | transloco">
      <form class="flex flex-col gap-4" (submit)="onSubmit($event)">
        @if (network() === 'NATIONAL') {
          <sw-select
            [label]="'railhunter.trips.trainType' | transloco"
            [options]="nationalTypeOptions"
            [value]="trainType()"
            (valueChange)="setNationalType($event)"
          />
        } @else {
          <sw-select
            [label]="'railhunter.trips.mode' | transloco"
            [options]="idfModeOptions"
            [value]="trainType()"
            (valueChange)="setIdfMode($event)"
          />
          <sw-select
            [label]="'railhunter.trips.line' | transloco"
            [options]="lineOptions()"
            [value]="lineCode() ?? ''"
            [placeholder]="'railhunter.trips.chooseLineFirst' | transloco"
            (valueChange)="setLine($event)"
          />
        }

        <rh-station-field
          [stations]="departureStations()"
          [label]="'railhunter.trips.departure' | transloco"
          [value]="from()"
          (valueChange)="onFromChange($event)"
          [excludeId]="to()?.id ?? null"
        />
        <div class="flex justify-center">
          <sw-icon-button
            glyph="⇅"
            size="sm"
            [label]="'railhunter.trips.swapStations' | transloco"
            [disabled]="from() === null || to() === null"
            (pressed)="swap()"
          />
        </div>
        @if (arrivalEnabled()) {
          <rh-station-field
            [stations]="arrivalStations()"
            [label]="'railhunter.trips.arrival' | transloco"
            [value]="to()"
            (valueChange)="onToChange($event)"
            [excludeId]="from()?.id ?? null"
          />
        } @else {
          <div>
            <p class="mb-1 block text-sm font-medium text-content-muted">
              {{ 'railhunter.trips.arrival' | transloco }}
            </p>
            <p class="border border-border bg-surface-sunken px-3 py-2 text-sm text-content-subtle">
              {{ arrivalHintKey() | transloco }}
            </p>
          </div>
        }

        <div>
          <label [for]="dateId" class="mb-1 block text-sm font-medium text-content">
            {{ 'railhunter.trips.date' | transloco }}
          </label>
          <input
            [id]="dateId"
            type="date"
            class="w-full border border-border bg-surface px-3 py-2 text-sm text-content"
            [max]="maxDate"
            [value]="date()"
            (input)="onDateInput($event)"
          />
        </div>

        @if (errorKey(); as key) {
          <p
            role="alert"
            class="border border-border bg-surface-sunken px-3 py-2 text-sm text-alert"
          >
            {{ key | transloco }}
          </p>
        }

        <div modal-footer class="mt-2 flex justify-end gap-2 border-t border-border pt-4">
          <sw-button
            variant="secondary"
            type="button"
            [disabled]="saving()"
            (pressed)="open.set(false)"
          >
            {{ 'railhunter.trips.cancel' | transloco }}
          </sw-button>
          <sw-button variant="primary" type="submit" [loading]="saving()" [disabled]="!canSubmit()">
            {{
              (trip() === null ? 'railhunter.trips.create' : 'railhunter.trips.save') | transloco
            }}
          </sw-button>
        </div>
      </form>
    </sw-modal>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TripDialog {
  private readonly store = inject(JourneyStore);
  private readonly destroyRef = inject(DestroyRef);

  /** Whether the modal is shown. */
  readonly open = model(false);
  /** The journey being edited, `null` to create one on the current network. */
  readonly trip = input<Trip | null>(null);

  protected readonly network = computed(() => this.trip()?.network ?? this.store.network());
  protected readonly titleKey = computed(() =>
    this.trip() === null ? 'railhunter.trips.createTitle' : 'railhunter.trips.editTitle',
  );

  protected readonly trainType = signal<TrainType>('TGV');
  protected readonly lineCode = signal<string | null>(null);
  protected readonly from = signal<NationalStation | IdfStation | null>(null);
  protected readonly to = signal<NationalStation | IdfStation | null>(null);
  protected readonly date = signal('');
  protected readonly saving = signal(false);
  protected readonly errorKey = signal<string | null>(null);

  protected readonly maxDate = today();
  protected readonly dateId = 'rh-trip-dialog-date';

  protected readonly nationalTypeOptions: readonly SelectOption[] = NATIONAL_TRAIN_TYPES.map(
    (type) => ({ value: type, labelKey: `railhunter.trainTypes.${type}` }),
  );
  protected readonly idfModeOptions: readonly SelectOption[] = IDF_TRAIN_TYPES.map((mode) => ({
    value: mode,
    labelKey: `railhunter.trainTypes.${mode}`,
  }));

  protected readonly lineOptions = computed<readonly SelectOption[]>(() =>
    linesOfMode(this.store.idfLines(), this.trainType()).map((line) => ({
      value: line.code,
      label: line.name,
    })),
  );

  protected readonly departureStations = computed<readonly (NationalStation | IdfStation)[]>(() => {
    if (this.network() === 'NATIONAL')
      return stationsWithService(this.store.nationalStations(), this.trainType());
    const line = this.lineCode();
    return line === null ? [] : stationsOfLine(this.store.idfStations(), line);
  });

  protected readonly arrivalStations = computed<readonly (NationalStation | IdfStation)[]>(() => {
    if (this.network() === 'NATIONAL') {
      const from = this.from();
      return from === null
        ? []
        : reachableFrom(this.store.nationalStations(), from, this.trainType());
    }
    return this.departureStations();
  });

  protected readonly arrivalEnabled = computed(() =>
    this.network() === 'NATIONAL' ? this.from() !== null : this.lineCode() !== null,
  );

  protected readonly arrivalHintKey = computed(() =>
    this.network() === 'NATIONAL'
      ? 'railhunter.trips.arrivalChooseDepartureFirst'
      : 'railhunter.trips.chooseLineFirst',
  );

  protected readonly canSubmit = computed(() => {
    const from = this.from();
    const to = this.to();
    if (from === null || to === null || from.id === to.id || this.saving()) return false;
    if (this.network() === 'IDF') return this.lineCode() !== null;
    return true;
  });

  constructor() {
    effect(() => {
      if (this.open()) untracked(() => this.reset());
    });
  }

  protected setNationalType(value: string): void {
    const type = NATIONAL_TRAIN_TYPES.find((candidate) => candidate === value);
    if (type === undefined) return;
    this.trainType.set(type);
    this.errorKey.set(null);
    const from = this.from();
    const to = this.to();
    if (from !== null && !hasServiceOfType(from, type)) {
      this.from.set(null);
      this.to.set(null);
    } else if (from !== null && to !== null && !sharesServiceOfType(from, to, type)) {
      this.to.set(null);
    }
  }

  protected setIdfMode(value: string): void {
    const mode = IDF_TRAIN_TYPES.find((candidate) => candidate === value);
    if (mode === undefined) return;
    this.trainType.set(mode);
    this.errorKey.set(null);
    const line = this.lineCode();
    if (line === null || !linesOfMode(this.store.idfLines(), mode).some((l) => l.code === line))
      this.lineCode.set(null);
    this.from.set(null);
    this.to.set(null);
  }

  protected setLine(value: string): void {
    this.lineCode.set(value === '' ? null : value);
    this.errorKey.set(null);
    this.from.set(null);
    this.to.set(null);
  }

  protected onFromChange(station: NationalStation | IdfStation | null): void {
    this.from.set(station);
    this.errorKey.set(null);
    const to = this.to();
    if (station !== null && to !== null && !this.linked(station, to)) this.to.set(null);
  }

  protected onToChange(station: NationalStation | IdfStation | null): void {
    this.to.set(station);
    this.errorKey.set(null);
  }

  protected swap(): void {
    const from = this.from();
    const to = this.to();
    if (from === null || to === null) return;
    this.from.set(to);
    this.to.set(from);
  }

  protected onDateInput(event: Event): void {
    this.date.set((event.target as HTMLInputElement).value);
  }

  protected onSubmit(event: Event): void {
    event.preventDefault();
    if (!this.canSubmit()) return;
    const from = this.from();
    const to = this.to();
    if (from === null || to === null) return;
    const network = this.network();
    const request: TripRequest = {
      network,
      fromId: from.id,
      toId: to.id,
      trainType: this.trainType(),
      lineCode: network === 'IDF' ? this.lineCode() : null,
      date: this.date() === '' ? null : this.date(),
    };
    this.saving.set(true);
    this.errorKey.set(null);
    const trip = this.trip();
    const call = trip === null ? this.store.create(request) : this.store.update(trip.id, request);
    call.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.saving.set(false);
        this.open.set(false);
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.errorKey.set(refusalKey(error));
      },
    });
  }

  private linked(from: NationalStation | IdfStation, to: NationalStation | IdfStation): boolean {
    if (this.network() === 'NATIONAL') return sharesServiceOfType(from, to, this.trainType());
    const line = this.lineCode();
    return line !== null && isOnLine(to, line);
  }

  private reset(): void {
    const trip = this.trip();
    this.saving.set(false);
    this.errorKey.set(null);
    this.date.set(trip?.date ?? '');
    if (this.network() === 'NATIONAL') {
      this.trainType.set(
        trip !== null && isNationalType(trip.trainType) ? trip.trainType : NATIONAL_TRAIN_TYPES[0],
      );
      this.lineCode.set(null);
      this.from.set(trip === null ? null : findById(this.store.nationalStations(), trip.fromId));
      this.to.set(trip === null ? null : findById(this.store.nationalStations(), trip.toId));
    } else {
      this.trainType.set(
        trip !== null && isIdfType(trip.trainType) ? trip.trainType : IDF_TRAIN_TYPES[0],
      );
      this.lineCode.set(trip?.lineCode ?? null);
      this.from.set(trip === null ? null : findById(this.store.idfStations(), trip.fromId));
      this.to.set(trip === null ? null : findById(this.store.idfStations(), trip.toId));
    }
  }
}

function isNationalType(type: TrainType): boolean {
  return (NATIONAL_TRAIN_TYPES as readonly string[]).includes(type);
}

function isIdfType(type: TrainType): boolean {
  return (IDF_TRAIN_TYPES as readonly string[]).includes(type);
}

function findById<T extends { readonly id: string }>(stations: readonly T[], id: string): T | null {
  return stations.find((station) => station.id === id) ?? null;
}
