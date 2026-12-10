import type { NetworkScope } from './types';

export interface LeaderboardEntry {
  id: string;
  name: string;
  rank: number;
  isCurrentUser: boolean;
  totalKm: number;
  uniqueKm: number;
  networkPercent: number;
  tripsCount: number;
  regionsCount: number;
  linesCount?: number;
  topTrainType: string;
}

export interface NetworkComparison {
  scope: NetworkScope;
  user: {
    id: string;
    name: string;
    uniqueKm: number;
    totalKm: number;
    tripsCount: number;
    networkPercent: number;
    regionsCount: number;
    linesCount: number;
  };
  rival: {
    id: string;
    name: string;
    uniqueKm: number;
    totalKm: number;
    tripsCount: number;
    networkPercent: number;
    regionsCount: number;
    linesCount: number;
  };
  commonKm: number;
  userExclusiveKm: number;
  rivalExclusiveKm: number;
  overlapPercent: number; // commonKm / min(userUniqueKm, rivalUniqueKm) * 100
  commonRegions: string[];
  userOnlyRegions: string[];
  rivalOnlyRegions: string[];
  commonLines: string[];
  userOnlyLines: string[];
  rivalOnlyLines: string[];
}
