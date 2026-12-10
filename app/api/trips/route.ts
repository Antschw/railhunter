import { NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { getCurrentUser } from '@/lib/auth';
import { getDb, type DbTripRow } from '@/lib/db';
import { computeRoute, getGraph, RouteError } from '@/lib/rail';
import { computeIdfRoute, getIdfStations, IdfRouteError } from '@/lib/rail-idf';
import { parseTripDate, rowToTrip } from '@/lib/trips';
import type { Trip } from '@/lib/types';

export const runtime = 'nodejs';

export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Non authentifié.' }, { status: 401 });

  const url = new URL(req.url);
  const network = url.searchParams.get('network');

  let rows: DbTripRow[];
  if (network === 'idf' || network === 'national') {
    rows = getDb()
      .prepare('SELECT * FROM trips WHERE user_id = ? AND network = ? ORDER BY (date IS NULL), date DESC, created_at DESC')
      .all(user.id, network) as unknown as DbTripRow[];
  } else {
    rows = getDb()
      .prepare('SELECT * FROM trips WHERE user_id = ? ORDER BY (date IS NULL), date DESC, created_at DESC')
      .all(user.id) as unknown as DbTripRow[];
  }

  return NextResponse.json({ trips: rows.map(rowToTrip) });
}

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Non authentifié.' }, { status: 401 });

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'Requête invalide.' }, { status: 400 });
  }

  const fromId = String(body.fromId ?? '');
  const toId = String(body.toId ?? '');
  const network = (body.network === 'idf' ? 'idf' : 'national') as 'national' | 'idf';
  const trainType = String(body.trainType ?? (network === 'idf' ? 'Métro' : 'TGV'));
  const lineCode = String(body.lineCode ?? '');
  const date = parseTripDate(body.date);
  if (date === undefined) {
    return NextResponse.json({ error: 'Date invalide.' }, { status: 400 });
  }

  try {
    const id = randomUUID();
    const createdAt = new Date().toISOString();

    if (network === 'idf') {
      const allIdf = await getIdfStations();
      const from = allIdf.find((s) => s.id === fromId);
      const to = allIdf.find((s) => s.id === toId);
      if (!from || !to) {
        return NextResponse.json({ error: 'Station introuvable dans le réseau d’Île-de-France.' }, { status: 400 });
      }

      const effectiveLineCode = lineCode || from.lines.find((l) => to.lines.includes(l));
      if (!effectiveLineCode) {
        return NextResponse.json({ error: 'Aucune ligne commune sans correspondance sélectionnée.' }, { status: 400 });
      }

      const route = await computeIdfRoute(fromId, toId, effectiveLineCode);

      getDb()
        .prepare(
          `INSERT INTO trips (id, user_id, network, from_id, from_name, to_id, to_name, date, train_type, line_name, distance_km, path, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          id,
          user.id,
          'idf',
          from.id,
          from.name,
          to.id,
          to.name,
          date,
          trainType,
          route.lineName,
          route.distanceKm,
          JSON.stringify(route.path),
          createdAt,
        );

      const trip: Trip = {
        id,
        network: 'idf',
        fromId: from.id,
        fromName: from.name,
        toId: to.id,
        toName: to.name,
        date,
        trainType,
        lineName: route.lineName,
        distanceKm: route.distanceKm,
        path: route.path,
        createdAt,
      };
      return NextResponse.json({ trip }, { status: 201 });
    }

    // Réseau National
    const graph = await getGraph();
    const from = graph.stations.get(fromId);
    const to = graph.stations.get(toId);
    if (!from || !to) {
      return NextResponse.json({ error: 'Gare introuvable dans le réseau national.' }, { status: 400 });
    }

    const route = await computeRoute(fromId, toId, trainType as any);

    getDb()
      .prepare(
        `INSERT INTO trips (id, user_id, network, from_id, from_name, to_id, to_name, date, train_type, line_name, distance_km, path, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        id,
        user.id,
        'national',
        from.id,
        from.name,
        to.id,
        to.name,
        date,
        trainType,
        null,
        route.distanceKm,
        JSON.stringify(route.path),
        createdAt,
      );

    const trip: Trip = {
      id,
      network: 'national',
      fromId: from.id,
      fromName: from.name,
      toId: to.id,
      toName: to.name,
      date,
      trainType,
      distanceKm: route.distanceKm,
      path: route.path,
      createdAt,
    };
    return NextResponse.json({ trip }, { status: 201 });
  } catch (error) {
    if (error instanceof RouteError || error instanceof IdfRouteError) {
      return NextResponse.json({ error: error.message }, { status: 422 });
    }
    console.error(error);
    return NextResponse.json({ error: 'Erreur lors du calcul de l’itinéraire.' }, { status: 500 });
  }
}
