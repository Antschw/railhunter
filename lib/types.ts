export type NetworkScope = 'national' | 'idf';

export type NationalTrainType = 'TGV' | 'TER' | 'Train de nuit' | 'Intercités';
export type IdfMode = 'Métro' | 'RER' | 'Transilien' | 'Tramway';

export type TrainType = NationalTrainType | IdfMode | 'Île-de-France';

export const TRAIN_TYPES_NATIONAL: NationalTrainType[] = [
  'TGV',
  'TER',
  'Train de nuit',
  'Intercités',
];

export const TRAIN_TYPES = TRAIN_TYPES_NATIONAL;

export const IDF_MODES: IdfMode[] = ['Métro', 'RER', 'Transilien', 'Tramway'];

export const TRAIN_COLORS: Record<string, string> = {
  TGV: '#C8102E', // Rouge Carmin TGV signature & élégant
  TER: '#059669', // Vert Émeraude régional lumineux & harmonieux
  'Train de nuit': '#3730A3', // Bleu Nuit Indigo stellaire
  Intercités: '#EA580C', // Orange Cuivre / Terracotta chaleureux
  Métro: '#EAB308',
  RER: '#E11D48',
  Transilien: '#0D9488',
  Tramway: '#3B82F6',
  'Île-de-France': '#0284C7',
  Eurostar: '#7C3AED',
  Autre: '#64748B',
};

export const TRAIN_DESCRIPTIONS: Record<string, string> = {
  TGV: 'TGV INOUI, OUIGO, Lyria, Eurostar & lignes à grande vitesse',
  TER: 'Trains Express Régionaux sur lignes classiques',
  'Train de nuit': 'Intercités de nuit (liaisons nocturnes directes)',
  Intercités: 'Lignes nationales de jour hors LGV',
  Métro: 'Lignes de métro RATP (1 à 14, 3bis, 7bis)',
  RER: 'Réseau Express Régional d’Île-de-France (lignes A à E)',
  Transilien: 'Lignes de banlieue SNCF Île-de-France (H, J, K, L, N, P, R, U, V)',
  Tramway: 'Lignes de tramway d’Île-de-France (T1 à T14)',
};

export const TOTAL_NATIONAL_KM = 27080;
export const TOTAL_IDF_KM = 2087;
export const TOTAL_NETWORK_KM = TOTAL_NATIONAL_KM;

export interface Station {
  id: string;
  name: string;
  lon: number;
  lat: number;
  aliases: string[];
  commune: string;
  ridership: number;
  services: string[];
}

export interface IDFStation {
  id: string;
  name: string;
  lon: number;
  lat: number;
  commune: string;
  lines: string[];
  modes: string[];
  color?: string;
}

export interface Trip {
  id: string;
  network?: NetworkScope;
  fromId: string;
  fromName: string;
  toId: string;
  toName: string;
  date: string | null;
  trainType: string;
  lineName?: string | null;
  distanceKm: number;
  path: [number, number][];
  createdAt: string;
}

export interface Stats {
  totalTrips: number;
  totalKm: number;
  uniqueKm: number;
  networkPercent: number;
  uniqueStations: number;
  longest: { fromName: string; toName: string; distanceKm: number } | null;
  byType: { type: string; count: number; km: number }[];
}

export interface SessionUser {
  id: string;
  email: string;
  name: string;
}
