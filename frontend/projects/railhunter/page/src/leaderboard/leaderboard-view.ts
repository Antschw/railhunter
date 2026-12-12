import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { Avatar, Badge, Button, EmptyState, Spinner } from '@antschw/schwager-ui';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { catchError, map, of, switchMap } from 'rxjs';

import { formatKm } from '../core/format';
import { JourneyStore } from '../core/journey-store';
import type { Leaderboard, LeaderboardEntry } from '../core/models';
import { RailhunterApi } from '../core/railhunter-api';
import { ComparisonDialog } from './comparison-dialog';
import {
  activeLanguage,
  callerInTopTen,
  coverageWidth,
  formatPercent,
  trainColor,
} from './leaderboard-utils';

type LoadStatus = 'loading' | 'ready' | 'failed';
type LoadResult = { readonly ok: true; readonly board: Leaderboard } | { readonly ok: false };

/**
 * The top ten of the current network and the rank of the caller.
 *
 * The leaderboard is reloaded when the network changes or when the number of journeys of the caller
 * changes; the previous request is cancelled. Every traveller but the caller can be compared with.
 */
@Component({
  selector: 'rh-leaderboard-view',
  imports: [Avatar, Badge, Button, ComparisonDialog, EmptyState, Spinner, TranslocoPipe],
  template: `
    <div class="flex flex-col gap-4 p-4 sm:p-6">
      <h2 class="text-lg font-semibold text-content">
        {{ 'railhunter.leaderboard.heading' | transloco }}
      </h2>

      @if (status() === 'loading') {
        <div class="flex justify-center p-12">
          <sw-spinner [label]="'railhunter.loading' | transloco" />
        </div>
      } @else if (status() === 'failed') {
        <sw-empty-state
          glyph="×"
          [title]="'railhunter.leaderboard.loadFailed' | transloco"
          [message]="'railhunter.leaderboard.loadFailedHint' | transloco"
        >
          <sw-button empty-state-action variant="secondary" (pressed)="retry()">
            {{ 'railhunter.retry' | transloco }}
          </sw-button>
        </sw-empty-state>
      } @else if (board(); as board) {
        @if (board.entries.length === 0) {
          <sw-empty-state
            [title]="'railhunter.leaderboard.empty' | transloco"
            [message]="'railhunter.leaderboard.emptyHint' | transloco"
          />
        } @else {
          <div class="overflow-x-auto border border-border bg-surface">
            <table class="w-full border-collapse text-left text-sm">
              <caption class="sr-only">
                {{
                  'railhunter.leaderboard.caption' | transloco
                }}
              </caption>
              <thead>
                <tr
                  class="border-b border-border text-xs font-semibold uppercase tracking-wide text-content-muted"
                >
                  <th scope="col" class="px-3 py-3 text-left">
                    {{ 'railhunter.leaderboard.columns.rank' | transloco }}
                  </th>
                  <th scope="col" class="px-3 py-3 text-left">
                    {{ 'railhunter.leaderboard.columns.traveller' | transloco }}
                  </th>
                  <th scope="col" class="px-3 py-3 text-left">
                    {{ 'railhunter.leaderboard.columns.uniqueKm' | transloco }}
                  </th>
                  <th scope="col" class="hidden px-3 py-3 text-left sm:table-cell">
                    {{ 'railhunter.leaderboard.columns.coverage' | transloco }}
                  </th>
                  <th scope="col" class="hidden px-3 py-3 text-left md:table-cell">
                    {{ 'railhunter.leaderboard.columns.totalKm' | transloco }}
                  </th>
                  <th scope="col" class="hidden px-3 py-3 text-left md:table-cell">
                    {{ 'railhunter.leaderboard.columns.journeys' | transloco }}
                  </th>
                  <th scope="col" class="hidden px-3 py-3 text-left lg:table-cell">
                    {{
                      (isIdf()
                        ? 'railhunter.leaderboard.columns.lines'
                        : 'railhunter.leaderboard.columns.regions'
                      ) | transloco
                    }}
                  </th>
                  <th scope="col" class="hidden px-3 py-3 text-left lg:table-cell">
                    {{ 'railhunter.leaderboard.columns.favouriteTrain' | transloco }}
                  </th>
                  <th scope="col" class="px-3 py-3 text-right">
                    <span class="sr-only">{{
                      'railhunter.leaderboard.columns.compare' | transloco
                    }}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                @for (entry of board.entries; track entry.userId) {
                  <tr
                    class="border-b border-border last:border-b-0"
                    [class.bg-surface-sunken]="entry.currentUser"
                  >
                    <th scope="row" class="whitespace-nowrap px-3 py-3 font-semibold text-content">
                      #{{ entry.rank }}
                    </th>
                    <td class="px-3 py-3">
                      <div class="flex items-center gap-2">
                        <sw-avatar
                          [userId]="entry.userId"
                          [displayName]="entry.displayName"
                          [hasAvatar]="entry.hasAvatar"
                          size="sm"
                        />
                        <span class="min-w-0 truncate font-medium text-content">
                          {{ entry.displayName }}
                        </span>
                        @if (entry.currentUser) {
                          <sw-badge tone="accent" size="sm">
                            {{ 'railhunter.leaderboard.you' | transloco }}
                          </sw-badge>
                        }
                      </div>
                    </td>
                    <td class="whitespace-nowrap px-3 py-3 font-semibold text-content">
                      {{ formatKm(entry.uniqueKm, language()) }}
                    </td>
                    <td class="hidden px-3 py-3 sm:table-cell">
                      <div class="flex items-center gap-2">
                        <div class="h-1 w-20 bg-surface-sunken" aria-hidden="true">
                          <div
                            class="h-full bg-accent"
                            [style.width.%]="coverageWidth(entry.networkPercent)"
                          ></div>
                        </div>
                        <span class="text-xs text-content-muted">
                          {{ formatPercent(entry.networkPercent, language()) }}
                        </span>
                      </div>
                    </td>
                    <td class="hidden whitespace-nowrap px-3 py-3 text-content-muted md:table-cell">
                      {{ formatKm(entry.totalKm, language()) }}
                    </td>
                    <td class="hidden px-3 py-3 text-content-muted md:table-cell">
                      {{ entry.trips }}
                    </td>
                    <td class="hidden px-3 py-3 text-content-muted lg:table-cell">
                      {{ isIdf() ? entry.lines : entry.regions }}
                    </td>
                    <td class="hidden px-3 py-3 lg:table-cell">
                      <sw-badge tone="neutral" size="sm">
                        <span
                          class="mr-1 inline-block size-2 rounded-full"
                          [style.background-color]="trainColor(entry.topTrainType)"
                          aria-hidden="true"
                        ></span>
                        {{ 'railhunter.trainTypes.' + entry.topTrainType | transloco }}
                      </sw-badge>
                    </td>
                    <td class="px-3 py-3 text-right">
                      @if (!entry.currentUser) {
                        <sw-button variant="outline" size="sm" (pressed)="openComparison(entry)">
                          {{ 'railhunter.leaderboard.columns.compare' | transloco }}
                        </sw-button>
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }

        @if (board.currentUserRank !== null) {
          @if (!callerInTopTen(board)) {
            <p class="text-sm text-content-muted">
              {{
                'railhunter.leaderboard.yourRank'
                  | transloco: { rank: board.currentUserRank, travellers: board.travellers }
              }}
            </p>
          }
        } @else {
          <div class="flex flex-wrap items-center gap-3">
            <p class="text-sm text-content-muted">
              {{ 'railhunter.leaderboard.noRank' | transloco }}
            </p>
            <sw-button variant="primary" size="sm" (pressed)="addJourney()">
              {{ 'railhunter.leaderboard.addJourney' | transloco }}
            </sw-button>
          </div>
        }
      }

      @if (compared(); as entry) {
        <rh-comparison-dialog
          [userId]="entry.userId"
          [displayName]="entry.displayName"
          [network]="store.network()"
          (closed)="compared.set(null)"
        />
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LeaderboardView {
  protected readonly store = inject(JourneyStore);
  private readonly api = inject(RailhunterApi);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly transloco = inject(TranslocoService);

  protected readonly board = signal<Leaderboard | null>(null);
  protected readonly status = signal<LoadStatus>('loading');
  protected readonly compared = signal<LeaderboardEntry | null>(null);

  private readonly retryCount = signal(0);

  protected readonly language = activeLanguage(this.transloco);
  protected readonly isIdf = computed(() => this.store.network() === 'IDF');
  protected readonly formatKm = formatKm;
  protected readonly formatPercent = formatPercent;
  protected readonly coverageWidth = coverageWidth;
  protected readonly trainColor = trainColor;
  protected readonly callerInTopTen = callerInTopTen;

  constructor() {
    toObservable(
      computed(() => ({
        network: this.store.network(),
        trips: this.store.networkTrips().length,
        retry: this.retryCount(),
      })),
    )
      .pipe(
        switchMap(({ network }) => {
          this.status.set('loading');
          return this.api.leaderboard(network).pipe(
            map((board): LoadResult => ({ ok: true, board })),
            catchError(() => of<LoadResult>({ ok: false })),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe((result) => {
        if (result.ok) {
          this.board.set(result.board);
          this.status.set('ready');
        } else {
          this.board.set(null);
          this.status.set('failed');
        }
      });
  }

  /** Loads the leaderboard again. */
  protected retry(): void {
    this.retryCount.update((count) => count + 1);
  }

  /** Opens the comparison with another traveller. */
  protected openComparison(entry: LeaderboardEntry): void {
    this.compared.set(entry);
  }

  /** Goes to the journeys view with the journey dialog opened. */
  protected addJourney(): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { view: 'trips', add: '1' },
      queryParamsHandling: 'merge',
    });
  }
}
