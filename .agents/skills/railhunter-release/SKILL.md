---
name: railhunter-release
description: Versioning, compatibility and release rules for the two RailHunter artefacts (Maven jar and Angular library) pulled automatically by the schwager.fr hub. Read before bumping a version, changing a public contract, tagging, or touching .github/.
---

# RailHunter releases: never break the hub

The hub merges minor and patch updates of RailHunter **automatically** when its CI passes. A wrong version number
therefore reaches production without a human looking at it. `AGENTS.md` sections 3 and 9 are the source of truth.

## What is a public contract

- Every REST route under `/api/apps/railhunter`, its payloads and status codes.
- The database schema produced by the `V6xxx` Flyway scripts.
- The exports of the Angular library (`public-api.ts`), the entry component name, the i18n scope and keys used by
  the hub (`apps.railhunter.*` tile labels live in the hub).
- The required versions of `module-api`, `schwager-bom`, `schwager-build-parent` and `@antschw/schwager-ui`.

## Choosing the version

| Change | Version |
|:--|:--|
| Route or payload removed or changed incompatibly, export renamed, non-additive migration (drop, rename, type change, NOT NULL on existing data), new major of a hub contract | **major** |
| New feature, new route, new optional field, additive migration | minor |
| Bug fix with no contract change | patch |

When in doubt, it is a major: say so and ask the maintainer.

## Releasing

1. `main` is green and the `CHANGELOG` section for the version is written (Conventional Commits drive it).
2. The maintainer creates tag `vX.Y.Z` on `main`. The release workflow builds and tests, then publishes
   `fr.schwager:railhunter:X.Y.Z` and `@antschw/railhunter@X.Y.Z` together.
3. Never publish from a workstation, never reuse or move a tag, never republish a version. A bad release is fixed by
   a new patch release.

## Compatibility with the hub

- Before a release that raises a hub contract version, check that this version is already the one used by the hub
  (otherwise the grouped Renovate PR in the hub cannot pass).
- Flyway scripts are append-only: a released script is never edited or deleted, because the hub database already
  recorded its checksum.

## Never

- Never put a token in a workflow file, `settings.xml` or `.npmrc`: workflows use `secrets.GITHUB_TOKEN` or named
  repository secrets.
- Never change `.github/` or this skill without a pull request reviewed by the hub maintainer (CODEOWNERS).
