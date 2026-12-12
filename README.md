# RailHunter

Record the train journeys you made across France, see them on a map, and turn them into statistics, achievements
and a leaderboard: national network (SNCF) and Ile-de-France (metro, RER, Transilien, tramway).

## Status

RailHunter is being converted into a **pluggable application of the schwager.fr hub**: a Quarkus (Java 25) backend
module and an Angular library, both released from this repository and pulled by the hub at each new version. The hub
provides accounts, authentication, the dashboard and the application shell.

The code currently at the root (`app/`, `components/`, `lib/`, `scripts/`) is the **legacy Next.js prototype**. It is
kept as a functional reference until the conversion is complete and will then be removed. The conversion starts once
the hub has published the contracts it depends on.

**Contributors and AI agents: read [AGENTS.md](./AGENTS.md) before any change.** It is the single source of truth for
the architecture, the coding rules and the release process.

## Running the legacy prototype

Requires Node.js 24 or later (it uses the built-in `node:sqlite`).

```shell
npm install
npm run data   # builds public/data from data/raw (see below)
npm run seed   # creates a local demo account and sample trips
npm run dev
```

The local SQLite database is created under `data/` and is never committed.

## Data sources

Network, station and ridership data are open data. Each dataset keeps its own licence: check it on the dataset page
before reusing the derived files in `public/data/`.

| Source | Datasets | Used for |
|:--|:--|:--|
| [SNCF open data](https://data.sncf.com) | `formes-des-lignes-du-rfn`, `liste-des-gares`, `frequentation-gares` | National network geometry, stations, ridership |
| [Contours administratifs, Etalab](https://www.data.gouv.fr/datasets/contours-administratifs) | `regions-100m` | Region outlines |
| [Ile-de-France Mobilites open data](https://data.iledefrance-mobilites.fr) | network traces and station locations | Ile-de-France network |
| [OpenFreeMap](https://openfreemap.org) | vector tiles and fonts (OpenStreetMap data) | Base map |

`scripts/download-data.mjs` fetches the SNCF datasets and the region outlines into `data/raw/` (git-ignored). The Ile-de-France files
(`traces-idf.geojson`, `emplacement-des-gares-idf.geojson`, `gares-idf.geojson`) are currently downloaded by hand from
the Ile-de-France Mobilites portal.

Map data © OpenStreetMap contributors.

## Licence

No licence has been granted yet: all rights reserved. Being able to read this code does not give the right to reuse
it.
