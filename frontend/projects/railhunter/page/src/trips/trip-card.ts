import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { Button, IconButton } from '@antschw/schwager-ui';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';

import { JourneyStore } from '../core/journey-store';
import { formatDay, formatKm } from '../core/format';
import type { Trip } from '../core/models';
import { TRAIN_COLORS } from '../core/train-colors';

/**
 * One journey of the list: its stations, date and distance, a badge of its train type or of its
 * line with the official colours, and the actions on it.
 */
@Component({
  selector: 'rh-trip-card',
  imports: [Button, IconButton, TranslocoPipe],
  template: `
    <article class="flex flex-wrap items-center gap-x-4 gap-y-3 py-4">
      @if (line(); as idfLine) {
        <span
          class="inline-flex min-w-8 items-center justify-center px-2 py-1 text-xs font-bold"
          [style.background-color]="idfLine.color"
          [style.color]="idfLine.textColor"
          >{{ idfLine.shortName }}</span
        >
      } @else {
        <span class="inline-flex items-center gap-1.5">
          <span
            class="inline-block size-2.5"
            [style.background-color]="TRAIN_COLORS[trip().trainType]"
          ></span>
          <span class="text-xs font-semibold text-content">{{
            'railhunter.trainTypes.' + trip().trainType | transloco
          }}</span>
        </span>
      }
      <div class="min-w-0 flex-1 basis-48">
        <p class="truncate text-sm font-medium text-content">
          {{ trip().fromName }} → {{ trip().toName }}
        </p>
        <p class="mt-0.5 text-xs text-content-muted">
          {{ day() ?? ('railhunter.trips.undated' | transloco) }} · {{ km() }}
        </p>
      </div>
      <div class="flex items-center gap-1.5">
        <sw-button variant="outline" size="sm" (pressed)="showOnMap()">{{
          'railhunter.trips.showOnMap' | transloco
        }}</sw-button>
        <sw-icon-button
          icon="pencil"
          size="sm"
          [label]="editLabel()"
          (pressed)="edit.emit(trip())"
        />
        <sw-icon-button
          icon="trash"
          size="sm"
          [label]="deleteLabel()"
          (pressed)="delete.emit(trip())"
        />
      </div>
    </article>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TripCard {
  private readonly store = inject(JourneyStore);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly transloco = inject(TranslocoService);

  private readonly langChanges = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang(),
  });
  protected readonly lang = computed(() => {
    this.langChanges();
    return this.transloco.getActiveLang();
  });

  protected readonly TRAIN_COLORS = TRAIN_COLORS;

  readonly trip = input.required<Trip>();
  /** Asks to edit the journey. */
  readonly edit = output<Trip>();
  /** Asks to delete the journey. */
  readonly delete = output<Trip>();

  protected readonly line = computed(() => this.store.line(this.trip().lineCode));
  protected readonly km = computed(() => formatKm(this.trip().distanceKm, this.lang()));
  protected readonly day = computed(() => {
    const date = this.trip().date;
    return date === null ? null : formatDay(date, this.lang());
  });
  protected readonly editLabel = computed(() => {
    this.lang();
    return this.transloco.translate('railhunter.trips.editAction', {
      from: this.trip().fromName,
      to: this.trip().toName,
    });
  });
  protected readonly deleteLabel = computed(() => {
    this.lang();
    return this.transloco.translate('railhunter.trips.deleteAction', {
      from: this.trip().fromName,
      to: this.trip().toName,
    });
  });

  /** Highlights the journey on the map and switches to the map view. */
  protected showOnMap(): void {
    this.store.selectedTripId.set(this.trip().id);
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { view: 'map' },
      queryParamsHandling: 'merge',
    });
  }
}
