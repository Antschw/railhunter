/** Payloads of the RailHunter API. */

export type Network = 'NATIONAL' | 'IDF';

export type NationalTrainType = 'TGV' | 'TER' | 'NIGHT_TRAIN' | 'INTERCITES';
export type IdfTrainType = 'METRO' | 'RER' | 'TRANSILIEN' | 'TRAMWAY';
export type TrainType = NationalTrainType | IdfTrainType;

export const NATIONAL_TRAIN_TYPES: readonly NationalTrainType[] = [
  'TGV',
  'TER',
  'NIGHT_TRAIN',
  'INTERCITES',
];
export const IDF_TRAIN_TYPES: readonly IdfTrainType[] = ['METRO', 'RER', 'TRANSILIEN', 'TRAMWAY'];

/** Length of each network, the reference of every coverage percentage. */
export const NETWORK_KM: Readonly<Record<Network, number>> = { NATIONAL: 27080, IDF: 2087 };

/** The thirteen regions of France, metropolitan and Corsica, as codes; their names are translation keys. */
export type RegionCode =
  | 'ARA'
  | 'BFC'
  | 'BRE'
  | 'CVL'
  | 'GES'
  | 'HDF'
  | 'IDF'
  | 'NOR'
  | 'NAQ'
  | 'OCC'
  | 'PDL'
  | 'PAC'
  | 'COR';

/** A region of the grid served by `GET /network/regions`. */
export interface RegionEntry {
  readonly code: RegionCode;
  /** Kilometres of railway network operated in the region, the reference of a coverage percentage. */
  readonly networkKm: number;
}

/**
 * The regions of metropolitan France as a grid of cells, served by `GET /network/regions`.
 *
 * @remarks The cell of a point is `column = floor((lon - west) * cellsPerDegree)`,
 * `row = floor((lat - south) * cellsPerDegree)`. A row is a flat list of pairs `column, index`:
 * from that column on, the region is `regions[index]`, or none for `-1`.
 */
export interface RegionGridData {
  readonly west: number;
  readonly south: number;
  readonly cellsPerDegree: number;
  readonly columns: number;
  readonly regions: readonly RegionEntry[];
  readonly rows: readonly (readonly number[])[];
}

/** Longitude then latitude. */
export type Position = readonly [number, number];

export interface Trip {
  readonly id: string;
  readonly network: Network;
  readonly fromId: string;
  readonly fromName: string;
  readonly toId: string;
  readonly toName: string;
  /** `YYYY-MM-DD`, or `null` when the traveller does not remember the day. */
  readonly date: string | null;
  readonly trainType: TrainType;
  readonly lineCode: string | null;
  readonly distanceKm: number;
  readonly path: readonly Position[];
  readonly createdAt: string;
}

export interface TripRequest {
  readonly network: Network;
  readonly fromId: string;
  readonly toId: string;
  readonly trainType: TrainType;
  readonly lineCode?: string | null;
  readonly date?: string | null;
}

export interface NationalStation {
  readonly id: string;
  readonly name: string;
  readonly lon: number;
  readonly lat: number;
  readonly aliases: readonly string[];
  readonly commune: string;
  readonly ridership: number;
  /** The region the station sits in, or `null` abroad. */
  readonly region: RegionCode | null;
  /** `<trainType>:<code>`: two stations sharing one are linked by a direct train of that type. */
  readonly services: readonly string[];
}

export interface IdfStation {
  readonly id: string;
  readonly name: string;
  readonly lon: number;
  readonly lat: number;
  readonly commune: string;
  readonly lines: readonly string[];
  readonly modes: readonly IdfTrainType[];
  readonly color?: string;
}

export interface IdfLine {
  readonly code: string;
  readonly name: string;
  readonly shortName: string;
  readonly mode: IdfTrainType;
  readonly color: string;
  readonly textColor: string;
}

export interface LeaderboardEntry {
  readonly rank: number;
  readonly userId: string;
  readonly displayName: string;
  readonly hasAvatar: boolean;
  readonly currentUser: boolean;
  readonly totalKm: number;
  readonly uniqueKm: number;
  readonly networkPercent: number;
  readonly trips: number;
  readonly regions: number;
  readonly lines: number;
  readonly topTrainType: TrainType;
}

export interface Leaderboard {
  readonly network: Network;
  readonly entries: readonly LeaderboardEntry[];
  readonly currentUserRank: number | null;
  readonly travellers: number;
}

export interface Comparison {
  readonly network: Network;
  readonly other: { readonly userId: string; readonly displayName: string };
  readonly commonKm: number;
  readonly callerOnlyKm: number;
  readonly otherOnlyKm: number;
  readonly overlapPercent: number;
  readonly commonRegions: number;
  readonly callerOnlyRegions: number;
  readonly otherOnlyRegions: number;
  readonly commonLines: number;
  readonly callerOnlyLines: number;
  readonly otherOnlyLines: number;
}

/** Why the server refused a request; each has its sentence under `errors` in the translations. */
export type RefusalReason =
  | 'TRIP_NOT_FOUND'
  | 'TRAVELLER_NOT_FOUND'
  | 'STATION_NOT_FOUND'
  | 'SAME_STATION'
  | 'TRAIN_TYPE_MISMATCH'
  | 'NO_DIRECT_SERVICE'
  | 'LINE_MISMATCH'
  | 'NO_ROUTE';
