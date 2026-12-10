---
name: railhunter-java-backend
description: Build, test and style rules for the RailHunter Java 25 / Quarkus backend module (hub SPI, NullAway, Spotless, AssertJ, Flyway range, i18n). Read before writing or changing any file under backend/.
---

# RailHunter backend: how to write Java that the hub accepts

`AGENTS.md` at the repository root is the source of truth (sections 2, 3, 5, 7, 8). This skill is the working
summary. If the `backend/` directory does not exist yet, the project is still in phase 0 or 1: stop and report.

## Commands (from `backend/`)

```shell
mvn -q spotless:apply              # always before compiling; CI runs spotless:check
mvn -q verify                      # compile with NullAway, unit and integration tests
mvn -q test -Dtest=<Class>Test*    # one test class, @Nested classes included
```

- A JDK 25 is required (`JAVA_HOME` must point to it): "release version 25 not supported" means the wrong JDK.
- The parent POM, the BOM and `module-api` come from GitHub Packages: a resolution error means the developer's Maven
  `settings.xml` lacks a `read:packages` token. Never commit a `settings.xml`, never inline a token.
- `@QuarkusTest` needs Docker (Testcontainers). If Docker is down, say so in the report and run the unit tests only;
  never "fix" it by changing configuration.
- `-q` hides success: exit code 0 means green.

## Module shape

- `RailhunterModule implements fr.schwager.module.ApplicationModule`, `@ApplicationScoped`: `code()` returns
  `railhunter`; routes live under `/api/apps/railhunter`.
- Every resource class: `@Path("/api/apps/railhunter/...")` and `@RolesAllowed("USER")`.
- Caller identity: inject `JsonWebToken` and use `UUID.fromString(jwt.getSubject())` in one small caller helper;
  never accept a user id from the request to choose whose data is touched.
- Another user's trip is answered as not found (404).
- User display names: `fr.schwager.module.directory.UserDirectory`. Never query hub tables.
- Tables `railhunter_*`; Flyway scripts in `src/main/resources/db/migration-apps/V6xxx__railhunter_<what>.sql`.
  Never edit a released script: add a new one.
- Config: `@ConfigMapping(prefix = "railhunter")`, each key documented in `docs/configuration.md`.

## Null-safety (NullAway + JSpecify, a compilation error)

- Every package under `src/main` has a `package-info.java`; a new package is born with it:

  ```java
  /** Null-marked: every type in this package is non-null unless annotated {@code @Nullable}. */
  @NullMarked
  package fr.schwager.apps.railhunter.service;

  import org.jspecify.annotations.NullMarked;
  ```
- Only `org.jspecify.annotations.Nullable`. Placement: `public @Nullable String title;`, record component
  `@Nullable String title,`, return `static @Nullable String f(...)`, array `double @Nullable []`.
- Optional DTO fields, nullable columns and methods that may return null are annotated. Never
  `@SuppressWarnings("NullAway")`.

## Code rules

- English only, no accented character in a `.java` file.
- Javadoc in JDK style, self-contained: never cite `AGENTS.md`, an ADR, `docs/` or a section number.
- SLF4J: `private static final Logger LOG = LoggerFactory.getLogger(X.class);`, `{}` placeholders, throwable last.
- Layers: resource validates and routes; service holds logic and `@Transactional`; repository is Panache; DTOs are
  records; MapStruct mappers; business exceptions carry an i18n key and arguments and leave as RFC 9457 Problem
  Details through an `ExceptionMapper`.
- A key added to `messages.properties` goes to `messages_fr.properties` too; Bean Validation keys go to
  `ValidationMessages.properties`, `_en` AND `_fr`. Double apostrophes in `MessageFormat` messages with `{0}`.
- Closed sets (train types, networks) are Java enums validated at the boundary, never free strings.

## Tests

- JUnit 6 + AssertJ + Mockito. No `org.junit.jupiter.api.Assertions`:
  - `assertEquals(a, b)` becomes `assertThat(b).isEqualTo(a)`
  - `assertThrows(X.class, r)` becomes `assertThatExceptionOfType(X.class).isThrownBy(r)`
- Hamcrest only inside RestAssured `.body(...)`.
- Unit tests in the same package as the class, package-private `@Inject` fields set directly with Mockito mocks; no
  network, no real clock (inject `java.time.Clock`).
- snake_case behaviour names: `a_trip_of_another_account_is_not_found()`.
- Routing changes must keep the distances of `data/routing-test.json`.

## Never

- Never commit or push unless the maintainer asked you to; never touch git history.
- Never read or print `.env*` (except `.env.example`), `settings.xml`, `.npmrc`, or `data/*.db*`.
- Never copy code from the hub repository; depend on its published artefacts only.
