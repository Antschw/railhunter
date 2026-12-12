import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import {
  Button,
  EmptyState,
  Segmented,
  type SegmentedOption,
  Spinner,
  type TabItem,
  Tabs,
} from '@antschw/schwager-ui';
import { TranslocoPipe, provideTranslocoScope } from '@jsverse/transloco';
import { map } from 'rxjs';

import { AchievementsView } from './achievements/achievements-view';
import { JourneyStore } from './core/journey-store';
import type { Network } from './core/models';
import { LeaderboardView } from './leaderboard/leaderboard-view';
import { MapView } from './map/map-view';
import { StatsView } from './stats/stats-view';
import { TripsView } from './trips/trips-view';

const VIEWS = ['map', 'trips', 'stats', 'achievements', 'leaderboard'] as const;
type ViewName = (typeof VIEWS)[number];

/**
 * Entry component of the application, loaded on demand by the host router.
 *
 * The current view lives in the `view` query parameter, so that it survives a reload and can be linked.
 */
@Component({
  selector: 'rh-page',
  host: { class: 'flex h-full w-full flex-col bg-surface text-content' },
  imports: [
    AchievementsView,
    Button,
    EmptyState,
    LeaderboardView,
    MapView,
    Segmented,
    Spinner,
    StatsView,
    Tabs,
    TranslocoPipe,
    TripsView,
  ],
  providers: [JourneyStore, provideTranslocoScope('railhunter')],
  template: `
    <nav
      class="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-2"
      [attr.aria-label]="'railhunter.title' | transloco"
    >
      <sw-tabs
        [items]="tabs"
        [value]="view()"
        [label]="'railhunter.views.label' | transloco"
        (valueChange)="show($event)"
      />
      <sw-segmented
        class="w-full sm:w-64"
        [options]="networks"
        [value]="store.network()"
        [ariaLabel]="'railhunter.networks.label' | transloco"
        (valueChange)="selectNetwork($event)"
      />
    </nav>
    <main class="relative min-h-0 flex-1 overflow-auto">
      @if (store.ready()) {
        @switch (view()) {
          @case ('map') {
            <rh-map-view class="absolute inset-0" />
          }
          @case ('trips') {
            <rh-trips-view />
          }
          @case ('stats') {
            <rh-stats-view />
          }
          @case ('achievements') {
            <rh-achievements-view />
          }
          @case ('leaderboard') {
            <rh-leaderboard-view />
          }
        }
      } @else if (store.failed()) {
        <sw-empty-state
          glyph="×"
          [title]="'railhunter.loadFailed' | transloco"
          [message]="'railhunter.loadFailedHint' | transloco"
        >
          <sw-button empty-state-action variant="secondary" (pressed)="store.load()">{{
            'railhunter.retry' | transloco
          }}</sw-button>
        </sw-empty-state>
      } @else {
        <div class="flex justify-center p-12">
          <sw-spinner [label]="'railhunter.loading' | transloco" />
        </div>
      }
    </main>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RailhunterPage {
  protected readonly store = inject(JourneyStore);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  protected readonly view = toSignal(
    this.route.queryParamMap.pipe(map((params) => toView(params.get('view')))),
    { initialValue: 'map' as ViewName },
  );

  protected readonly tabs: readonly TabItem[] = VIEWS.map((view) => ({
    value: view,
    labelKey: `railhunter.views.${view}`,
  }));

  protected readonly networks: readonly SegmentedOption[] = (['NATIONAL', 'IDF'] as const).map(
    (network) => ({ value: network, labelKey: `railhunter.networks.${network}` }),
  );

  constructor() {
    this.store.load();
  }

  protected show(view: string): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { view },
      queryParamsHandling: 'merge',
    });
  }

  protected selectNetwork(network: string): void {
    this.store.network.set(network as Network);
    this.store.selectedTripId.set(null);
  }
}

function toView(value: string | null): ViewName {
  return VIEWS.find((view) => view === value) ?? 'map';
}
