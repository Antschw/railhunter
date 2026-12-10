import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { getDb, type DbTripRow } from '@/lib/db';
import { computeRoute, getGraph, RouteError } from '@/lib/rail';
import { computeIdfRoute, getIdfStations, IdfRouteError } from '@/lib/rail-idf';
import { parseTripDate, rowToTrip } from '@/lib/trips';
import type { Trip } from '@/lib/types';

export const runtime = 'nodejs';

type Params = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, { params }: Params) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Non authentifié.' }, { status: 401 });
  const { id } = await params;

  const db = getDb();
  const existing = db
    .prepare('SELECT * FROM trips WHERE id = ? AND user_id = ?')
    .get(id, user.id) as unknown as DbTripRow | undefined;
  if (!existing) return NextResponse.json({ error: 'Trajet introuvable.' }, { status: 404 });

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'Requête invalide.' }, { status: 400 });
  }

  const network = (body.network ?? existing.network ?? 'national') as 'national' | 'idf';
  const trainType = String(body.trainType ?? existing.train_type);
  const lineCode = String(body.lineCode ?? '');
  const date = body.date === undefined ? existing.date : parseTripDate(body.date);
  if (date === undefined) {
    return NextResponse.json({ error: 'Date invalide.' }, { status: 400 });
  }

  const fromId = body.fromId === undefined ? existing.from_id : String(body.fromId);
  const toId = body.toId === undefined ? existing.to_id : String(body.toId);

  try {
    if (network === 'idf') {
      const allIdf = await getIdfStations();
      const from = allIdf.find((s) => s.id === fromId);
      const to = allIdf.find((s) => s.id === toId);
      if (!from || !to) {
        return NextResponse.json({ error: 'Station introuvable dans le réseau d’Île-de-France.' }, { status: 400 });
      }

      let distanceKm = existing.distance_km;
      let path = existing.path;
      let lineName = existing.line_name;

      if (fromId !== existing.from_id || toId !== existing.to_id || lineCode) {
        const effectiveLineCode = lineCode || from.lines.find((l) => to.lines.includes(l));
        if (!effectiveLineCode) {
          return NextResponse.json({ error: 'Aucune ligne commune sans correspondance sélectionnée.' }, { status: 400 });
        }
        const route = await computeIdfRoute(fromId, toId, effectiveLineCode);
        distanceKm = route.distanceKm;
        path = JSON.stringify(route.path);
        lineName = route.lineName;
      }

      db.prepare(
        `UPDATE trips SET network = ?, from_id = ?, from_name = ?, to_id = ?, to_name = ?, date = ?, train_type = ?, line_name = ?, distance_km = ?, path = ?
         WHERE id = ? AND user_id = ?`,
      ).run('idf', from.id, from.name, to.id, to.name, date, trainType, lineName, distanceKm, path, id, user.id);

      const updated: Trip = {
        id,
        network: 'idf',
        fromId: from.id,
        fromName: from.name,
        toId: to.id,
        toName: to.name,
        date,
        trainType,
        lineName,
        distanceKm,
        path: JSON.parse(path) as [number, number][],
        createdAt: existing.created_at,
      };
      return NextResponse.json({ trip: updated });
    }

    // National
    const graph = await getGraph();
    const from = graph.stations.get(fromId);
    const to = graph.stations.get(toId);
    if (!from || !to) {
      return NextResponse.json({ error: 'Gare introuvable dans le réseau national.' }, { status: 400 });
    }

    let distanceKm = existing.distance_km;
    let path = existing.path;
    if (fromId !== existing.from_id || toId !== existing.to_id || trainType !== existing.train_type) {
      const route = await computeRoute(fromId, toId, trainType as any);
      distanceKm = route.distanceKm;
      path = JSON.stringify(route.path);
    }

    db.prepare(
      `UPDATE trips SET network = ?, from_id = ?, from_name = ?, to_id = ?, to_name = ?, date = ?, train_type = ?, line_name = ?, distance_km = ?, path = ?
       WHERE id = ? AND user_id = ?`,
    ).run('national', from.id, from.name, to.id, to.name, date, trainType, null, distanceKm, path, id, user.id);

    const updated: Trip = {
      id,
      network: 'national',
      fromId: from.id,
      fromName: from.name,
      toId: to.id,
      toName: to.name,
      date,
      trainType,
      distanceKm,
      path: JSON.parse(path) as [number, number][],
      createdAt: existing.created_at,
    };
    return NextResponse.json({ trip: updated });
  } catch (error) {
    if (error instanceof RouteError || error instanceof IdfRouteError) {
      return NextResponse.json({ error: error.message }, { status: 422 });
    }
    console.error(error);
    return NextResponse.json({ error: 'Erreur lors du calcul de l’itinéraire.' }, { status: 500 });
  }
}

export async function DELETE(_req: Request, { params }: Params) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Non authentifié.' }, { status: 401 });
  const { id } = await params;

  const result = getDb().prepare('DELETE FROM trips WHERE id = ? AND user_id = ?').run(id, user.id);
  if (result.changes === 0) return NextResponse.json({ error: 'Trajet introuvable.' }, { status: 404 });
  return NextResponse.json({ ok: true });
}
