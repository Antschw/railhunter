import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { HOST_SESSION } from '@antschw/schwager-app-api';
import { Button } from '@antschw/schwager-ui';
import { TranslocoPipe, provideTranslocoScope } from '@jsverse/transloco';

import { PingResponse, RailhunterApi } from './railhunter-api';

/**
 * Entry component of the railhunter application, lazy-loaded by the schwager.fr hub router.
 */
@Component({
  selector: 'rh-page',
  imports: [TranslocoPipe, Button],
  providers: [provideTranslocoScope('railhunter')],
  template: `
    <div class="min-h-screen bg-surface text-content">
      <main class="mx-auto flex max-w-2xl flex-col items-start gap-6 border-border p-6">
        <h1 class="text-2xl font-semibold">{{ 'railhunter.title' | transloco }}</h1>
        <p class="text-content-muted">
          @if (displayName(); as name) {
            {{ 'railhunter.greeting' | transloco: { name } }}
          } @else {
            {{ 'railhunter.anonymous' | transloco }}
          }
        </p>
        <sw-button variant="primary" size="md" [loading]="pinging()" (pressed)="ping()">
          {{ 'railhunter.ping' | transloco }}
        </sw-button>
        @if (version(); as currentVersion) {
          <p class="text-content-muted">
            {{ 'railhunter.version' | transloco: { version: currentVersion } }}
          </p>
        }
      </main>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RailhunterPage {
  private readonly session = inject(HOST_SESSION);
  private readonly api = inject(RailhunterApi);

  protected readonly displayName = computed(() => this.session.currentUser()?.displayName ?? null);
  protected readonly pinging = signal(false);
  protected readonly version = signal<string | null>(null);

  protected ping(): void {
    this.pinging.set(true);
    this.api.ping().subscribe({
      next: (response: PingResponse) => {
        this.version.set(response.version);
        this.pinging.set(false);
      },
      error: () => {
        this.pinging.set(false);
      },
    });
  }
}
