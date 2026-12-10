'use client';

import { ArrowRight, Pencil, TrainFront, Trash2 } from 'lucide-react';
import type { Trip } from '@/lib/types';
import { TRAIN_COLORS } from '@/lib/types';
import { getIdfLine } from '@/lib/idf-catalog';
import { formatDate, formatKm } from '@/lib/stations';

interface TripCardProps {
  trip: Trip;
  active: boolean;
  onSelect: () => void;
  onEdit: () => void;
  onDelete: () => void;
}

export function TripCard({ trip, active, onSelect, onEdit, onDelete }: TripCardProps) {
  const idfLine = trip.lineName ? getIdfLine(trip.lineName) : undefined;
  const color = idfLine ? idfLine.color : (TRAIN_COLORS[trip.trainType] ?? TRAIN_COLORS.Autre);
  const badgeLabel = trip.lineName || trip.trainType;

  return (
    <article
      data-trip-id={trip.id}
      role="button"
      tabIndex={0}
      aria-pressed={active}
      onClick={onSelect}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onSelect();
        }
      }}
      className={`group relative cursor-pointer rounded-xl border px-3 py-2.5 transition ${
        active
          ? 'border-brand-200 bg-brand-50/70 shadow-sm ring-1 ring-brand-100'
          : 'border-transparent hover:border-line hover:bg-slate-50'
      }`}
    >
      <div className="flex items-start gap-2.5">
        <span
          className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg font-bold text-[12px]"
          style={{
            backgroundColor: `${color}18`,
            color: color,
          }}
        >
          {idfLine ? idfLine.shortName : <TrainFront className="size-4" strokeWidth={2.1} />}
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 text-[13px] font-medium leading-snug text-ink">
            <span className="truncate">{trip.fromName}</span>
            <ArrowRight className="size-3.5 shrink-0 text-slate-400" />
            <span className="truncate">{trip.toName}</span>
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11.5px] text-muted">
            <span
              className="rounded-md px-1.5 py-0.5 text-[10.5px] font-semibold"
              style={{ backgroundColor: `${color}18`, color }}
            >
              {badgeLabel}
            </span>
            <span className="truncate">{formatDate(trip.date)}</span>
            <span className="text-slate-300">·</span>
            <span className="font-medium text-slate-600">{formatKm(trip.distanceKm)}</span>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-0.5 opacity-100 transition lg:opacity-0 lg:group-hover:opacity-100 lg:group-focus-within:opacity-100">
          <button
            type="button"
            aria-label={`Modifier le trajet ${trip.fromName} – ${trip.toName}`}
            onClick={(event) => {
              event.stopPropagation();
              onEdit();
            }}
            className="grid size-7 place-items-center rounded-md text-slate-400 transition hover:bg-white hover:text-brand-600 hover:shadow-sm"
          >
            <Pencil className="size-3.5" />
          </button>
          <button
            type="button"
            aria-label={`Supprimer le trajet ${trip.fromName} – ${trip.toName}`}
            onClick={(event) => {
              event.stopPropagation();
              onDelete();
            }}
            className="grid size-7 place-items-center rounded-md text-slate-400 transition hover:bg-white hover:text-rose-600 hover:shadow-sm"
          >
            <Trash2 className="size-3.5" />
          </button>
        </div>
      </div>
    </article>
  );
}
