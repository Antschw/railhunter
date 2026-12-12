import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { Button, ColumnChart, EmptyState, type ChartSeries } from '@antschw/schwager-ui';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';

import { JourneyStore } from '../core/journey-store';
import { formatKm } from '../core/format';
import type { TrainType } from '../core/models';
import { TRAIN_COLORS } from '../core/train-colors';
import { computeStatistics } from './statistics';

interface PeriodChart {
  readonly labels: readonly string[];
  readonly series: readonly ChartSeries[];
}

/**
 * The statistics of the journeys of the current network: figures, split by train type, by region
 * or by line, journeys per period and records.
 */
@Component({
  selector: 'rh-stats-view',
  imports: [Button, ColumnChart, EmptyState, TranslocoPipe],
  template: `
    @if (stats().totalTrips === 0) {
      <sw-empty-state
        [title]="'railhunter.stats.emptyTitle' | transloco"
        [message]="'railhunter.stats.emptyMessage' | transloco"
      >
        <sw-button empty-state-action variant="secondary" (pressed)="addJourney()">{{
          'railhunter.stats.emptyAction' | transloco
        }}</sw-button>
      </sw-empty-state>
    } @else {
      <div class="mx-auto flex w-full max-w-5xl flex-col gap-10 px-4 py-6">
        <section [attr.aria-label]="'railhunter.stats.figures.label' | transloco">
          <div class="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
            <div class="border border-border p-4">
              <p class="text-sm text-content-muted">
                {{ 'railhunter.stats.figures.uniqueKm' | transloco }}
              </p>
              <p class="mt-1 text-2xl font-semibold text-content">{{ km(stats().uniqueKm) }}</p>
            </div>
            <div class="border border-border p-4">
              <p class="text-sm text-content-muted">
                {{ 'railhunter.stats.figures.networkShare' | transloco }}
              </p>
              <p class="mt-1 text-2xl font-semibold text-content">{{ pct(stats().networkPct) }}</p>
            </div>
            <div class="border border-border p-4">
              <p class="text-sm text-content-muted">
                {{ 'railhunter.stats.figures.totalKm' | transloco }}
              </p>
              <p class="mt-1 text-2xl font-semibold text-content">{{ km(stats().cumulativeKm) }}</p>
            </div>
            <div class="border border-border p-4">
              <p class="text-sm text-content-muted">
                {{ 'railhunter.stats.figures.journeys' | transloco }}
              </p>
              <p class="mt-1 text-2xl font-semibold text-content">{{ stats().totalTrips }}</p>
            </div>
            <div class="border border-border p-4">
              <p class="text-sm text-content-muted">
                {{ 'railhunter.stats.figures.stations' | transloco }}
              </p>
              <p class="mt-1 text-2xl font-semibold text-content">
                {{ stats().passed.passedCount }} / {{ stats().passed.totalStations }}
              </p>
            </div>
          </div>
        </section>

        <section [attr.aria-label]="'railhunter.stats.sections.byType' | transloco">
          <h2 class="text-lg font-semibold text-content">
            {{ 'railhunter.stats.sections.byType' | transloco }}
          </h2>
          <div class="mt-4 flex flex-col gap-4">
            @for (entry of stats().byType; track entry.type) {
              <div>
                <div class="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-sm">
                  <span class="font-medium text-content">{{
                    'railhunter.trainTypes.' + entry.type | transloco
                  }}</span>
                  <span class="text-content-muted"
                    >{{ km(entry.km) }} · {{ tripsLabel(entry.trips) }} ·
                    {{ pct(entry.share) }}</span
                  >
                </div>
                <div class="mt-1 h-2 w-full bg-surface-sunken">
                  <div
                    class="h-full"
                    [style.background-color]="colorOf(entry.type)"
                    [style.width.%]="entry.share"
                  ></div>
                </div>
              </div>
            }
          </div>
        </section>

        @if (store.network() === 'NATIONAL') {
          <section [attr.aria-label]="'railhunter.stats.sections.byRegion' | transloco">
            <h2 class="text-lg font-semibold text-content">
              {{ 'railhunter.stats.sections.byRegion' | transloco }}
            </h2>
            <div class="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
              @for (region of regions(); track region.code) {
                <div class="border border-border p-4">
                  <div
                    class="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-sm"
                  >
                    <span class="font-medium text-content">{{
                      'railhunter.stats.regions.' + region.code | transloco
                    }}</span>
                    <span class="text-content-muted">{{ pct(region.pctNetwork) }}</span>
                  </div>
                  <p class="mt-1 text-sm text-content-muted">
                    {{ km(region.km) }} · {{ tripsLabel(region.trips) }}
                  </p>
                  <div class="mt-2 h-2 w-full bg-surface-sunken">
                    <div class="h-full bg-accent" [style.width.%]="region.pctNetwork"></div>
                  </div>
                </div>
              }
            </div>
          </section>
        } @else {
          <section [attr.aria-label]="'railhunter.stats.sections.byLine' | transloco">
            <h2 class="text-lg font-semibold text-content">
              {{ 'railhunter.stats.sections.byLine' | transloco }}
            </h2>
            <div class="mt-4 flex flex-col gap-4">
              @for (entry of stats().byLine; track entry.lineCode ?? 'unknown') {
                <div>
                  <div
                    class="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-sm"
                  >
                    <span class="font-medium text-content">{{ lineName(entry.lineCode) }}</span>
                    <span class="text-content-muted"
                      >{{ km(entry.km) }} · {{ tripsLabel(entry.trips) }} ·
                      {{ pct(entry.share) }}</span
                    >
                  </div>
                  <div class="mt-1 h-2 w-full bg-surface-sunken">
                    <div
                      class="h-full bg-accent"
                      [style.background-color]="lineColor(entry.lineCode)"
                      [style.width.%]="entry.share"
                    ></div>
                  </div>
                </div>
              }
            </div>
          </section>
        }

        @if (yearChart().labels.length > 0) {
          <section [attr.aria-label]="'railhunter.stats.sections.perYear' | transloco">
            <h2 class="text-lg font-semibold text-content">
              {{ 'railhunter.stats.sections.perYear' | transloco }}
            </h2>
            <sw-column-chart
              class="mt-4 block"
              [series]="yearChart().series"
              [labels]="yearChart().labels"
              [ariaLabel]="'railhunter.stats.yearChartAria' | transloco"
            />
          </section>
        }
        @if (latestYear() !== null && monthChart().labels.length > 0) {
          <section
            [attr.aria-label]="
              'railhunter.stats.sections.perMonth' | transloco: { year: latestYear() }
            "
          >
            <h2 class="text-lg font-semibold text-content">
              {{ 'railhunter.stats.sections.perMonth' | transloco: { year: latestYear() } }}
            </h2>
            <sw-column-chart
              class="mt-4 block"
              [series]="monthChart().series"
              [labels]="monthChart().labels"
              [ariaLabel]="'railhunter.stats.monthChartAria' | transloco"
            />
          </section>
        }

        <section [attr.aria-label]="'railhunter.stats.sections.records' | transloco">
          <h2 class="text-lg font-semibold text-content">
            {{ 'railhunter.stats.sections.records' | transloco }}
          </h2>
          <div class="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            @if (stats().longest; as longest) {
              <div class="border border-border p-4">
                <p class="text-sm text-content-muted">
                  {{ 'railhunter.stats.recordsLongest' | transloco }}
                </p>
                <p class="mt-1 text-sm text-content">
                  {{
                    'railhunter.stats.recordRow'
                      | transloco
                        : { from: longest.fromName, to: longest.toName, km: km(longest.distanceKm) }
                  }}
                </p>
              </div>
            }
            @if (stats().shortest; as shortest) {
              <div class="border border-border p-4">
                <p class="text-sm text-content-muted">
                  {{ 'railhunter.stats.recordsShortest' | transloco }}
                </p>
                <p class="mt-1 text-sm text-content">
                  {{
                    'railhunter.stats.recordRow'
                      | transloco
                        : {
                            from: shortest.fromName,
                            to: shortest.toName,
                            km: km(shortest.distanceKm),
                          }
                  }}
                </p>
              </div>
            }
          </div>
        </section>
      </div>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StatsView {
  protected readonly store = inject(JourneyStore);
  private readonly transloco = inject(TranslocoService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  private readonly langChanges = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang(),
  });
  /** The active language, re-read whenever Transloco announces a change. */
  protected readonly lang = computed(() => {
    this.langChanges();
    return this.transloco.getActiveLang();
  });

  private readonly stations = computed(() =>
    this.store.network() === 'NATIONAL' ? this.store.nationalStations() : this.store.idfStations(),
  );

  protected readonly stats = computed(() =>
    computeStatistics(
      this.store.networkTrips(),
      this.stations(),
      this.store.network(),
      this.store.regionGrid(),
    ),
  );

  /** The regions with at least one unique kilometre, most covered first. */
  protected readonly regions = computed(() =>
    this.stats().byRegion.filter((region) => region.km > 0),
  );

  protected readonly latestYear = computed(() => {
    const years = this.stats().perYear;
    return years.length > 0 ? years[years.length - 1].key : null;
  });

  private readonly latestYearMonths = computed(() => {
    const year = this.latestYear();
    return year === null
      ? []
      : this.stats().perMonth.filter((period) => period.key.startsWith(year));
  });

  protected readonly yearChart = computed<PeriodChart>(() => {
    this.lang();
    const periods = this.stats().perYear;
    return {
      labels: periods.map((period) => period.key),
      series: [this.periodSeries(periods)],
    };
  });

  protected readonly monthChart = computed<PeriodChart>(() => {
    this.lang();
    const periods = this.latestYearMonths();
    return {
      labels: periods.map((period) => this.monthLabel(period.key)),
      series: [this.periodSeries(periods)],
    };
  });

  private periodSeries(periods: readonly { key: string; count: number }[]): ChartSeries {
    return {
      key: 'trips',
      label: this.transloco.translate('railhunter.stats.chartSeries'),
      values: periods.map((period) => period.count),
    };
  }

  protected monthLabel(key: string): string {
    return new Intl.DateTimeFormat(this.lang(), { month: 'short', timeZone: 'UTC' }).format(
      new Date(`${key}-01T00:00:00Z`),
    );
  }

  /** Goes to the journeys view with the creation dialog opened. */
  protected addJourney(): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { view: 'trips', add: 1 },
      queryParamsHandling: 'merge',
    });
  }

  protected colorOf(type: TrainType): string {
    return TRAIN_COLORS[type];
  }

  protected lineName(code: string | null): string {
    const line = this.store.line(code);
    return line?.name ?? code ?? this.transloco.translate('railhunter.stats.lineUnknown');
  }

  protected lineColor(code: string | null): string | null {
    return this.store.line(code)?.color ?? null;
  }

  protected km(value: number): string {
    return formatKm(value, this.lang());
  }

  protected pct(value: number): string {
    return `${new Intl.NumberFormat(this.lang(), { maximumFractionDigits: 1 }).format(value)} %`;
  }

  protected tripsLabel(count: number): string {
    return this.transloco.translate(
      count === 1 ? 'railhunter.stats.tripsOne' : 'railhunter.stats.tripsOther',
      {
        count,
      },
    );
  }
}
