# API contract

Base path: `/api/apps/railhunter`. Every route requires a signed-in account that was granted the application.
Errors are RFC 9457 Problem Details; a refused request also carries a `reason`, the code the client translates.

| Method | Route | Purpose |
|:--|:--|:--|
| `GET` | `/trips?network=` | Journeys of the caller, most recent first, undated last. `network` is optional. |
| `POST` | `/trips` | Records a journey. `201` with the journey. |
| `PUT` | `/trips/{id}` | Replaces a journey. `200` with the journey. |
| `DELETE` | `/trips/{id}` | Deletes a journey. `204`. |
| `GET` | `/network/{network}/stations` | Stations of a network. Cached. |
| `GET` | `/network/{network}/tracks` | Tracks of a network, GeoJSON. Cached. |
| `GET` | `/network/regions` | Regions of metropolitan France, as a grid. Cached. |
| `GET` | `/network/idf/lines` | Lines of Ile-de-France with their official colours. Cached. |
| `GET` | `/leaderboard?network=` | Ten best travellers and the rank of the caller. `network` defaults to `NATIONAL`. |
| `GET` | `/leaderboard/{userId}/comparison?network=` | Kilometres and counts shared with another traveller. |
| `GET` | `/ping` | Version of the module. |

`{network}` is `national` or `idf` in a path. In JSON and in query parameters the values are `NATIONAL` and `IDF`.
Train types: `TGV`, `TER`, `NIGHT_TRAIN`, `INTERCITES` (national), `METRO`, `RER`, `TRANSILIEN`, `TRAMWAY`
(Ile-de-France).

## Journeys

Request of `POST` and `PUT`: `{ network, fromId, toId, trainType, lineCode?, date? }`. `date` is `YYYY-MM-DD`, today at
the latest. `lineCode` only matters on Ile-de-France; without it, the first line serving both stations is taken.

Response: `{ id, network, fromId, fromName, toId, toName, date, trainType, lineCode, distanceKm, path, createdAt }`.
`path` is a list of `[longitude, latitude]`. `date` and `lineCode` may be `null`.

The server computes the route. A journey of another account is answered `404`, exactly like a missing one.

| Status | `reason` |
|:--|:--|
| `404` | `TRIP_NOT_FOUND`, `TRAVELLER_NOT_FOUND` |
| `422` | `STATION_NOT_FOUND`, `SAME_STATION`, `TRAIN_TYPE_MISMATCH`, `NO_DIRECT_SERVICE`, `LINE_MISMATCH`, `NO_ROUTE` |

## Stations, tracks and lines

- National station: `{ id, name, lon, lat, aliases, commune, ridership, region, services }`. `region` is a region
  code, or `null` abroad. A service reads
  `<trainType>:<code>`; two stations sharing one are linked by a direct train of that type.
- Ile-de-France station: `{ id, name, lon, lat, commune, lines, modes, color }`.
- Regions: `{ west, south, cellsPerDegree, columns, regions, rows }`. `regions` lists `{ code, networkKm }`. The cell
  of a point is `column = floor((lon - west) * cellsPerDegree)`, `row = floor((lat - south) * cellsPerDegree)`. A row
  is a flat list of pairs `column, index`: from that column on, the region is `regions[index]`, or none for `-1`.
- Line: `{ code, name, shortName, mode, color, textColor }`.
- National track properties: `code`, `troncon`, `lgv` (`1` for a high-speed line). Ile-de-France track properties:
  `line`, `name`, `mode`, `modeLabel`, `color`.

## Leaderboard

`{ network, entries, currentUserRank, travellers }`, where an entry is `{ rank, userId, displayName, hasAvatar,
currentUser, totalKm, uniqueKm, networkPercent, trips, regions, lines, topTrainType }`. Only accounts with at least one
journey on the network appear. `currentUserRank` is `null` for a caller without any.

Comparison: `{ network, other: { userId, displayName }, commonKm, callerOnlyKm, otherOnlyKm, overlapPercent,
commonRegions, callerOnlyRegions, otherOnlyRegions, commonLines, callerOnlyLines, otherOnlyLines }`. Everything is a
number.

Both expose aggregates only: never a journey, a date, a station or an itinerary of another traveller.
