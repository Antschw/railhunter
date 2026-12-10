---
name: railhunter-frontend
description: Angular 22 library / Tailwind 4 / Transloco / Vitest rules for the RailHunter frontend consumed by the schwager.fr hub. Read before writing or changing anything under frontend/.
---

# RailHunter frontend: how to write Angular that the hub accepts

`AGENTS.md` sections 2, 3, 6, 7 and 8 are the source of truth; this is the working summary. If the `frontend/`
directory does not exist yet, the project is still in phase 0 or 1: stop and report.

## Commands (from `frontend/`)

```shell
npm test -- --no-watch     # Vitest, same as CI
npx ng lint                # ESLint flat config, must print "All files pass linting."
npx prettier --check .
npx ng build railhunter    # library build (ng-packagr), after any template, export or routing change
```

- Peer packages from GitHub Packages need a `read:packages` token in the developer's user-level `.npmrc`. Never commit
  an `.npmrc` with a token.

## It is a library, not an app

- The public API (`public-api.ts`) exports the entry component `RailhunterPage` and nothing the hub should not rely
  on. Renaming or removing an export is a breaking change (major version).
- Never call `bootstrapApplication`, never provide `HttpClient`, interceptors, a router root, Transloco root config or
  a theme: the hub does. Register the lazy scope with `provideTranslocoScope('railhunter')` on the entry component.
- Peer dependencies only for `@angular/*`, `@jsverse/transloco`, `maplibre-gl`, `rxjs`, `@antschw/schwager-ui`.
- The current user, notifications and theme come from the injection tokens of `@antschw/schwager-ui`; never decode a
  JWT, never read storage for auth data.
- HTTP calls: same-origin `/api/apps/railhunter/...` through typed services (`providedIn: 'root'`).

## Rules

- Standalone components, `ChangeDetectionStrategy.OnPush`, `inject()`, `signal()`, `computed()`, `effect()`.
  No NgModule, no Angular Material, no `any`.
- Layout: `core/` (services, state), `features/` (map, trips, stats, achievements, leaderboard, comparison),
  `models/` (strict interfaces mirroring the backend DTOs), `shared/` only for RailHunter-specific pieces.
- UI primitives come from `@antschw/schwager-ui` (button, icon, modal, form fields, badge, card, spinner, tabs):
  never recreate them.
- Theme: only semantic tokens (`bg-surface`, `bg-surface-sunken`, `text-content`, `text-content-muted`,
  `text-content-subtle`, `border-border`, `bg-accent`, `text-accent-text`, `text-ok`, `text-warn`, `text-alert`).
  Never a raw palette (`bg-slate-*`, `text-gray-*`), never a hex colour in a template, never a `dark:` variant.
  Official line and region colours are data in one typed constant file.
- Animations: `animate.enter` / `animate.leave` with `sw-enter-*` / `sw-leave-*`; no `@angular/animations`.
- Texts: Transloco keys in `i18n/en.json` AND `i18n/fr.json` in the same change; no hard-coded label.
- API errors (RFC 9457): show the translated message for their key, never the raw server text.
- `postMessage` only with an explicit target origin; check `event.origin` and `event.source` on receipt.

## Tests

- Vitest specs next to the file (`x.ts` / `x.spec.ts`) for services, state and components with logic. `TestBed` with
  `provideHttpClient()` + `provideHttpClientTesting()`, `HttpTestingController`, flush every request, `verify()`.
- Test behaviour (rendered text, emitted calls, signal values), not private methods.

## Never

- Never commit or push unless the maintainer asked you to.
- Never read `.env*` (except `.env.example`), `.npmrc`, or `data/*.db*`.
- Never copy code from the hub repository.
