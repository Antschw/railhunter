import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHostTesting, provideTranslocoTesting } from '@antschw/schwager-app-api/testing';
import { describe, expect, it } from 'vitest';

import { RailhunterPage } from './railhunter-page';

const SCOPE_LANGS = {
  'railhunter/en': {
    title: 'RailHunter',
    greeting: 'Hello {{name}}',
    anonymous: 'Hello traveller',
    ping: 'Ping the backend',
    version: 'Backend version: {{version}}',
  },
  'railhunter/fr': {
    title: 'RailHunter',
    greeting: 'Bonjour {{name}}',
    anonymous: 'Bonjour voyageur',
    ping: 'Interroger le backend',
    version: 'Version du backend : {{version}}',
  },
};

interface TestUser {
  readonly id: string;
  readonly firstName: string | null;
  readonly lastName: string | null;
  readonly displayName: string;
}

function createFixture(user: TestUser | null): ComponentFixture<RailhunterPage> {
  TestBed.configureTestingModule({
    imports: [RailhunterPage],
    providers: [
      provideHostTesting({ session: { currentUser: signal(user).asReadonly() } }),
      provideTranslocoTesting(SCOPE_LANGS),
      provideHttpClient(),
      provideHttpClientTesting(),
    ],
  });
  const fixture = TestBed.createComponent(RailhunterPage);
  fixture.detectChanges();
  return fixture;
}

describe('RailhunterPage', () => {
  it('greets the current user with their display name', () => {
    const fixture = createFixture({
      id: 'user-1',
      firstName: 'Antoine',
      lastName: null,
      displayName: 'Antoine',
    });

    expect(fixture.nativeElement.textContent as string).toContain('Hello Antoine');
  });

  it('falls back to the anonymous greeting when no user is signed in', () => {
    const fixture = createFixture(null);

    expect(fixture.nativeElement.textContent as string).toContain('Hello traveller');
  });

  it('calls the ping endpoint and shows the returned version when the button is pressed', () => {
    const fixture = createFixture({
      id: 'user-1',
      firstName: 'Antoine',
      lastName: null,
      displayName: 'Antoine',
    });
    const http = TestBed.inject(HttpTestingController);

    const button = fixture.nativeElement.querySelector('sw-button button') as HTMLButtonElement;
    button.click();
    fixture.detectChanges();

    const req = http.expectOne('/api/apps/railhunter/ping');
    expect(req.request.method).toBe('GET');
    req.flush({ userId: 'user-1', version: '1.2.3' });
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent as string).toContain('Backend version: 1.2.3');
    http.verify();
  });
});
