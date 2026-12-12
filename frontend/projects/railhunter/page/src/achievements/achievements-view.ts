import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Segmented, type SegmentedOption } from '@antschw/schwager-ui';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';

import { JourneyStore } from '../core/journey-store';
import {
  achievementContext,
  evaluateAchievements,
  type EvaluatedAchievement,
} from './achievements';

type AchievementFilter = 'all' | 'unlocked' | 'locked';

/**
 * The achievements of the traveller over the journeys of both networks, with a filter and a
 * progress bar per achievement.
 */
@Component({
  selector: 'rh-achievements-view',
  imports: [Segmented, TranslocoPipe],
  template: `
    <div class="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-6">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <p class="text-lg font-semibold text-content">
          {{
            'railhunter.achievements.summary'
              | transloco: { unlocked: unlockedCount(), total: achievements().length }
          }}
        </p>
        <sw-segmented
          class="w-full sm:w-80"
          [options]="filterOptions"
          [value]="filter()"
          [ariaLabel]="'railhunter.achievements.filterLabel' | transloco"
          (valueChange)="selectFilter($event)"
        />
      </div>
      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        @for (achievement of visible(); track achievement.id) {
          <article class="flex flex-col gap-2 border border-border p-5">
            <h3
              class="text-base font-semibold"
              [class.text-content]="achievement.unlocked"
              [class.text-content-muted]="!achievement.unlocked"
            >
              {{ title(achievement.id) }}
            </h3>
            <p
              class="text-sm"
              [class.text-content]="achievement.unlocked"
              [class.text-content-muted]="!achievement.unlocked"
            >
              {{ description(achievement.id) }}
            </p>
            <div class="mt-auto flex items-center gap-3 pt-2">
              <div
                class="h-2 flex-1 bg-surface-sunken"
                role="progressbar"
                aria-valuemin="0"
                aria-valuemax="100"
                [attr.aria-valuenow]="percent(achievement)"
                [attr.aria-label]="title(achievement.id)"
              >
                <div class="h-full bg-accent" [style.width.%]="percent(achievement)"></div>
              </div>
              <span
                class="text-sm"
                [class.text-content]="achievement.unlocked"
                [class.text-content-muted]="!achievement.unlocked"
              >
                {{
                  achievement.unlocked
                    ? ('railhunter.achievements.unlocked' | transloco)
                    : pctText(achievement)
                }}
              </span>
            </div>
          </article>
        }
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AchievementsView {
  protected readonly store = inject(JourneyStore);
  private readonly transloco = inject(TranslocoService);

  private readonly langChanges = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang(),
  });
  /** The active language, re-read whenever Transloco announces a change. */
  protected readonly lang = computed(() => {
    this.langChanges();
    return this.transloco.getActiveLang();
  });

  protected readonly achievements = computed(() =>
    evaluateAchievements(
      achievementContext(
        this.store.trips(),
        this.store.nationalStations(),
        this.store.regionGrid(),
      ),
    ),
  );

  protected readonly unlockedCount = computed(
    () => this.achievements().filter((a) => a.unlocked).length,
  );

  protected readonly filter = signal<AchievementFilter>('all');

  protected readonly visible = computed(() => {
    const filter = this.filter();
    return this.achievements().filter(
      (achievement) => filter === 'all' || (filter === 'unlocked') === achievement.unlocked,
    );
  });

  protected readonly filterOptions: readonly SegmentedOption[] = (
    ['all', 'unlocked', 'locked'] as const
  ).map((value) => ({ value, labelKey: `railhunter.achievements.filters.${value}` }));

  protected selectFilter(value: string): void {
    this.filter.set(value as AchievementFilter);
  }

  protected title(id: string): string {
    return this.transloco.translate(`railhunter.achievements.items.${id}.title`);
  }

  protected description(id: string): string {
    return this.transloco.translate(`railhunter.achievements.items.${id}.description`);
  }

  /** The progress as a whole percentage, the value of `aria-valuenow`. */
  protected percent(achievement: EvaluatedAchievement): number {
    return Math.round(achievement.progress * 100);
  }

  protected pctText(achievement: EvaluatedAchievement): string {
    return `${new Intl.NumberFormat(this.lang(), { maximumFractionDigits: 0 }).format(this.percent(achievement))} %`;
  }
}
