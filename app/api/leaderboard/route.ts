import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { getDb, type DbTripRow, type DbUserRow } from '@/lib/db';
import { rowToTrip, computeUniqueNetworkKm } from '@/lib/trips';
import { filterTripsByScope, getVisitedIdfLines, getVisitedRegions } from '@/lib/comparison';
import { TOTAL_IDF_KM, TOTAL_NATIONAL_KM, type NetworkScope } from '@/lib/types';
import type { LeaderboardEntry } from '@/lib/leaderboard-types';

export const runtime = 'nodejs';

export async function GET(req: Request) {
  const url = new URL(req.url);
  const scope: NetworkScope = url.searchParams.get('scope') === 'idf' ? 'idf' : 'national';

  const currentUser = await getCurrentUser();
  const db = getDb();

  const users = db.prepare('SELECT id, name, email FROM users').all() as unknown as DbUserRow[];

  const allEntries: Omit<LeaderboardEntry, 'rank'>[] = [];
  const totalNetworkKm = scope === 'idf' ? TOTAL_IDF_KM : TOTAL_NATIONAL_KM;
  const stepMeters = scope === 'idf' ? 100 : 300;

  for (const u of users) {
    const tripRows = db
      .prepare('SELECT * FROM trips WHERE user_id = ?')
      .all(u.id) as unknown as DbTripRow[];

    const allTrips = tripRows.map(rowToTrip);
    const trips = filterTripsByScope(allTrips, scope);

    const totalKm = Math.round(trips.reduce((sum, t) => sum + t.distanceKm, 0) * 10) / 10;
    const uniqueKm = computeUniqueNetworkKm(trips, stepMeters);
    const networkPercent = Math.min(100, Math.round((uniqueKm / totalNetworkKm) * 1000) / 10);
    const regionsCount = scope === 'idf' ? 1 : getVisitedRegions(trips).size;
    const linesCount = scope === 'idf' ? getVisitedIdfLines(trips).size : 0;

    // Determine top train type / mode
    const trainCounts = new Map<string, number>();
    for (const t of trips) {
      const label = scope === 'idf' ? (t.lineName || t.trainType) : t.trainType;
      trainCounts.set(label, (trainCounts.get(label) ?? 0) + 1);
    }
    let topTrainType = scope === 'idf' ? 'RER' : 'TER';
    let topCount = 0;
    for (const [type, count] of trainCounts.entries()) {
      if (count > topCount) {
        topTrainType = type;
        topCount = count;
      }
    }

    allEntries.push({
      id: u.id,
      name: u.name,
      isCurrentUser: currentUser ? u.id === currentUser.id : false,
      totalKm: Math.round(totalKm),
      uniqueKm,
      networkPercent,
      tripsCount: trips.length,
      regionsCount,
      linesCount,
      topTrainType,
    });
  }

  // Sort by unique km descending, then by total km descending
  allEntries.sort((a, b) => b.uniqueKm - a.uniqueKm || b.totalKm - a.totalKm);

  // Take top 10
  const top10 = allEntries.slice(0, 10);
  const leaderboard: LeaderboardEntry[] = top10.map((entry, idx) => ({
    ...entry,
    rank: idx + 1,
  }));

  // Find current user's rank in the overall ranking
  let currentUserRank: number | null = null;
  if (currentUser) {
    const userIndex = allEntries.findIndex((e) => e.id === currentUser.id);
    if (userIndex !== -1) {
      currentUserRank = userIndex + 1;
    }
  }

  return NextResponse.json({
    scope,
    leaderboard,
    currentUserRank,
    totalTravelers: allEntries.length,
  });
}
