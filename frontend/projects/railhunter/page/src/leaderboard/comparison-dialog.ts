import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Button, Modal, Spinner } from '@antschw/schwager-ui';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';

import { formatKm } from '../core/format';
import type { Comparison, Network } from '../core/models';
import { RailhunterApi } from '../core/railhunter-api';
import {
  activeLanguage,
  comparisonSegments,
  countsKey,
  countsParams,
  formatPercent,
} from './leaderboard-utils';

type ComparisonStatus = 'loading' | 'ready' | 'notFound' | 'failed';

/**
 * The comparison of the caller with another traveller: a bar split in three — only the caller,
 * in common, only the other — with the kilometres, the overlap and the regions or lines counts.
 *
 * The server sends aggregates only; a traveller without any journey is answered `404`.
 */
@Component({
  selector: 'rh-comparison-dialog',
  imports: [Button, Modal, Spinner, TranslocoPipe],
  template: `
    <sw-modal [open]="true" [title]="title()" (openChange)="onOpenChange($event)">
      <div class="flex flex-col gap-4">
        @if (status() === 'loading') {
          <div class="flex justify-center p-8">
            <sw-spinner [label]="'railhunter.leaderboard.dialog.loading' | transloco" />
          </div>
        } @else if (status() === 'notFound') {
          <p class="text-sm text-alert">
            {{ 'railhunter.errors.TRAVELLER_NOT_FOUND' | transloco }}
          </p>
        } @else if (status() === 'failed') {
          <p class="text-sm text-alert">{{ 'railhunter.errors.UNKNOWN' | transloco }}</p>
        } @else if (comparison(); as comparison) {
          <div
            class="flex h-2 w-full overflow-hidden rounded-full bg-surface-sunken"
            role="img"
            [attr.aria-label]="overlapText()"
          >
            <div class="h-full bg-accent/30" [style.width.%]="segments().onlyMe"></div>
            <div class="h-full bg-accent" [style.width.%]="segments().common"></div>
            <div class="h-full bg-accent/60" [style.width.%]="segments().onlyThem"></div>
          </div>
          <ul class="flex flex-col gap-1 text-sm text-content">
            <li class="flex items-center gap-2">
              <span
                class="inline-block size-2 shrink-0 rounded-full bg-accent/30"
                aria-hidden="true"
              ></span>
              <span
                >{{ 'railhunter.leaderboard.dialog.onlyMe' | transloco }} —
                {{ formatKm(comparison.callerOnlyKm, language()) }}</span
              >
            </li>
            <li class="flex items-center gap-2">
              <span
                class="inline-block size-2 shrink-0 rounded-full bg-accent"
                aria-hidden="true"
              ></span>
              <span
                >{{ 'railhunter.leaderboard.dialog.common' | transloco }} —
                {{ formatKm(comparison.commonKm, language()) }}</span
              >
            </li>
            <li class="flex items-center gap-2">
              <span
                class="inline-block size-2 shrink-0 rounded-full bg-accent/60"
                aria-hidden="true"
              ></span>
              <span
                >{{ 'railhunter.leaderboard.dialog.onlyThem' | transloco }} —
                {{ formatKm(comparison.otherOnlyKm, language()) }}</span
              >
            </li>
          </ul>
          <p class="text-sm text-content-muted">{{ overlapText() }}</p>
          <p class="text-sm text-content-muted">{{ countsText() }}</p>
        }
      </div>
      <sw-button modal-footer variant="secondary" (pressed)="closed.emit()">
        {{ 'railhunter.leaderboard.dialog.close' | transloco }}
      </sw-button>
    </sw-modal>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ComparisonDialog {
  /** The traveller to compare with. */
  readonly userId = input.required<string>();
  /** Their display name, shown in the title. */
  readonly displayName = input.required<string>();
  /** The network the comparison is computed on. */
  readonly network = input.required<Network>();
  /** Emitted when the dialog is closed. */
  readonly closed = output<void>();

  private readonly api = inject(RailhunterApi);
  private readonly transloco = inject(TranslocoService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly status = signal<ComparisonStatus>('loading');
  protected readonly comparison = signal<Comparison | null>(null);
  protected readonly segments = computed(() => comparisonSegments(this.comparison()));
  protected readonly language = activeLanguage(this.transloco);
  protected readonly formatKm = formatKm;

  protected readonly title = computed(() =>
    this.transloco.translate('railhunter.leaderboard.dialog.title', { name: this.displayName() }),
  );

  protected readonly overlapText = computed(() => {
    const comparison = this.comparison();
    if (comparison === null) return '';
    return this.transloco.translate('railhunter.leaderboard.dialog.overlap', {
      percent: formatPercent(comparison.overlapPercent, this.language()),
    });
  });

  protected readonly countsText = computed(() => {
    const comparison = this.comparison();
    if (comparison === null) return '';
    return this.transloco.translate(
      countsKey(this.network()),
      countsParams(this.network(), comparison),
    );
  });

  constructor() {
    effect(() => {
      const userId = this.userId();
      const network = this.network();
      this.status.set('loading');
      this.api
        .comparison(userId, network)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (comparison) => {
            this.comparison.set(comparison);
            this.status.set('ready');
          },
          error: (error: unknown) => {
            this.status.set(
              error instanceof HttpErrorResponse && error.status === 404 ? 'notFound' : 'failed',
            );
          },
        });
    });
  }

  protected onOpenChange(open: boolean): void {
    if (!open) this.closed.emit();
  }
}
