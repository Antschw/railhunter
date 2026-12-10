'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowUpDown,
  CalendarDays,
  CheckCircle2,
  Loader2,
  TrainFront,
  X,
} from 'lucide-react';
import {
  getServiceLabel,
  getSharedDirectServices,
  stationHasTrainType,
} from '@/lib/catalog';
import type { NationalTrainType, Station, Trip } from '@/lib/types';
import { TRAIN_COLORS, TRAIN_DESCRIPTIONS, TRAIN_TYPES_NATIONAL } from '@/lib/types';
import { StationCombobox } from './StationCombobox';

interface Props {
  open: boolean;
  mode: 'create' | 'edit';
  stations: Station[];
  initialTrip: Trip | null;
  onClose: () => void;
  onSubmit: (data: { from: Station; to: Station; date: string; trainType: NationalTrainType }) => Promise<void>;
}

function todayLocal() {
  const d = new Date();
  const offset = d.getTimezoneOffset();
  return new Date(d.getTime() - offset * 60000).toISOString().slice(0, 10);
}

const PLACEHOLDERS_BY_TYPE: Record<NationalTrainType, { from: string; to: string }> = {
  TGV: { from: 'Ex. Paris Gare de Lyon', to: 'Ex. Marseille Saint-Charles' },
  TER: { from: 'Ex. Lyon Part Dieu', to: 'Ex. Annecy' },
  'Train de nuit': { from: 'Ex. Paris Austerlitz', to: 'Ex. Briançon ou Nice' },
  Intercités: { from: 'Ex. Paris Austerlitz', to: 'Ex. Limoges Bénédictins' },
};

export function TripModal({ open, mode, stations, initialTrip, onClose, onSubmit }: Props) {
  const [trainType, setTrainType] = useState<NationalTrainType>('TGV');
  const [from, setFrom] = useState<Station | null>(null);
  const [to, setTo] = useState<Station | null>(null);
  const [date, setDate] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const stationById = useMemo(() => new Map(stations.map((s) => [s.id, s])), [stations]);

  useEffect(() => {
    if (!open) return;
    const initialType = (initialTrip?.trainType as NationalTrainType) || 'TGV';
    setTrainType(TRAIN_TYPES_NATIONAL.includes(initialType) ? initialType : 'TGV');
    setFrom(initialTrip ? stationById.get(initialTrip.fromId) ?? null : null);
    setTo(initialTrip ? stationById.get(initialTrip.toId) ?? null : null);
    setDate(initialTrip?.date ?? '');
    setError(null);
    setSaving(false);
  }, [open, initialTrip, stationById]);

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  // Step 2: Only stations served by the selected trainType
  const departureStations = useMemo(
    () => stations.filter((s) => stationHasTrainType(s, trainType)),
    [stations, trainType],
  );

  // Step 3: Only stations reachable by a direct train (sans correspondance) from `from`
  const arrivalStations = useMemo(() => {
    if (!from) return [];
    return departureStations.filter(
      (s) => s.id !== from.id && getSharedDirectServices(from, s, trainType).length > 0,
    );
  }, [departureStations, from, trainType]);

  // Active direct service labels between `from` and `to`
  const activeServices = useMemo(() => {
    if (!from || !to) return [];
    return getSharedDirectServices(from, to, trainType).map(getServiceLabel);
  }, [from, to, trainType]);

  if (!open) return null;

  function handleSelectTrainType(nextType: NationalTrainType) {
    setTrainType(nextType);
    setError(null);
    if (from && !stationHasTrainType(from, nextType)) {
      setFrom(null);
      setTo(null);
    } else if (from && to && getSharedDirectServices(from, to, nextType).length === 0) {
      setTo(null);
    }
  }

  function handleSelectFrom(nextFrom: Station | null) {
    setFrom(nextFrom);
    setError(null);
    if (!nextFrom) {
      setTo(null);
    } else if (to && getSharedDirectServices(nextFrom, to, trainType).length === 0) {
      setTo(null);
    }
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!from || !to) {
      setError('Choisissez une gare de départ et une gare d’arrivée.');
      return;
    }
    if (from.id === to.id) {
      setError('Les deux gares doivent être différentes.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSubmit({ from, to, date, trainType });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible d’enregistrer ce trajet.');
      setSaving(false);
    }
  }

  function swap() {
    if (!from || !to) return;
    setFrom(to);
    setTo(from);
  }

  const placeholders = PLACEHOLDERS_BY_TYPE[trainType];

  return (
    <div className="fixed inset-0 z-[100] flex items-end justify-center bg-night-950/45 p-0 backdrop-blur-sm sm:items-center sm:p-6">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="trip-modal-title"
        className="animate-scale-in w-full max-w-[540px] overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl"
      >
        <div className="flex items-start justify-between border-b border-line px-6 py-4.5">
          <div className="flex items-center gap-3">
            <span className="grid size-10 place-items-center rounded-xl bg-brand-50 text-brand-600">
              <TrainFront className="size-5" />
            </span>
            <div>
              <h2 id="trip-modal-title" className="text-[17px] font-semibold tracking-tight text-ink">
                {mode === 'create' ? 'Ajouter un trajet effectué' : 'Modifier le trajet'}
              </h2>
              <p className="mt-0.5 text-[12.5px] text-muted">
                Liaisons directes sans correspondance · Tracé adapté au type de train
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="grid size-8 place-items-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="size-4.5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="px-6 py-5">
          {/* 1. Type de train */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <p className="text-[13px] font-medium text-slate-700">1. Type de train</p>
              <span className="text-[11.5px] text-slate-400">
                {trainType === 'TGV' ? 'Tracé sur LGV privilégié' : 'Tracé sur réseau classique / RER'}
              </span>
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {TRAIN_TYPES_NATIONAL.map((type) => {
                const color = TRAIN_COLORS[type];
                const selected = type === trainType;
                return (
                  <button
                    key={type}
                    type="button"
                    onClick={() => handleSelectTrainType(type)}
                    aria-pressed={selected}
                    className={`flex flex-col items-center justify-center gap-1.5 rounded-xl border px-1.5 py-2.5 text-center text-[11px] font-semibold leading-tight transition ${
                      selected
                        ? 'shadow-sm'
                        : 'border-line bg-white text-slate-500 hover:border-slate-300'
                    }`}
                    style={
                      selected
                        ? { borderColor: color, backgroundColor: `${color}12`, color }
                        : undefined
                    }
                  >
                    <span className="size-2.5 rounded-full" style={{ backgroundColor: color }} />
                    <span className="truncate max-w-full">{type}</span>
                  </button>
                );
              })}
            </div>
            <p className="mt-1.5 text-[11.5px] text-slate-400">{TRAIN_DESCRIPTIONS[trainType]}</p>
          </div>

          {/* 2 & 3. Gares de départ et d'arrivée */}
          <div className="mt-4 space-y-2.5">
            <StationCombobox
              label="2. Gare de départ"
              hint={`${departureStations.length} gares desservies`}
              stations={departureStations}
              value={from}
              onChange={handleSelectFrom}
              excludeId={to?.id}
              placeholder={placeholders.from}
              emptyMessage={`Aucune gare trouvée pour le réseau ${trainType}.`}
              badgeFn={(st) => {
                const srvs = st.services.filter((s) => s.startsWith(`${trainType}:`));
                const named = srvs.find((s) => !s.includes(':RFN-'));
                return named ? getServiceLabel(named) : null;
              }}
            />

            <div className="flex items-center gap-3 py-0.5">
              <span className="h-px flex-1 bg-line" />
              <button
                type="button"
                onClick={swap}
                disabled={!from || !to}
                aria-label="Inverser les gares"
                className="grid size-7 place-items-center rounded-full border border-line bg-white text-slate-500 shadow-sm transition hover:border-brand-200 hover:bg-brand-50 hover:text-brand-600 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ArrowUpDown className="size-3.5" />
              </button>
              <span className="h-px flex-1 bg-line" />
            </div>

            <StationCombobox
              label="3. Gare d’arrivée (train direct)"
              hint={
                from
                  ? `${arrivalStations.length} destination${arrivalStations.length > 1 ? 's' : ''} directe${arrivalStations.length > 1 ? 's' : ''}`
                  : 'Sans correspondance'
              }
              stations={arrivalStations}
              value={to}
              onChange={setTo}
              excludeId={from?.id}
              disabled={!from}
              placeholder={
                from ? placeholders.to : 'Choisissez d’abord une gare de départ…'
              }
              emptyMessage="Aucune liaison directe sans correspondance trouvée vers cette gare."
              badgeFn={(st) => {
                if (!from) return null;
                const shared = getSharedDirectServices(from, st, trainType);
                return shared.length > 0 ? getServiceLabel(shared[0]) : null;
              }}
            />
          </div>

          {from && to && activeServices.length > 0 && (
            <div className="mt-3.5 flex items-start gap-2.5 rounded-xl border border-emerald-200/80 bg-emerald-50/70 px-3.5 py-2.5 text-[12px] text-emerald-900">
              <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" />
              <div className="min-w-0 flex-1">
                <p className="font-semibold">Liaison directe validée (sans correspondance)</p>
                <p className="mt-0.5 truncate text-[11.5px] text-emerald-700">
                  {activeServices[0]}
                </p>
              </div>
            </div>
          )}

          {/* 4. Date du voyage */}
          <div className="mt-4">
            <label htmlFor="trip-date" className="mb-1.5 block text-[13px] font-medium text-slate-700">
              4. Date du voyage <span className="font-normal text-slate-400">(facultatif)</span>
            </label>
            <div className="relative">
              <CalendarDays className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
              <input
                id="trip-date"
                type="date"
                value={date}
                max={todayLocal()}
                onChange={(e) => setDate(e.target.value)}
                className="h-10 w-full rounded-xl border border-line bg-white pl-10 pr-3.5 text-sm text-ink outline-none transition focus:border-brand-500 focus:ring-4 focus:ring-brand-500/10"
              />
            </div>
          </div>

          {error && (
            <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-[13px] text-rose-700 animate-fade-in">
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="mt-5 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="h-10 rounded-xl px-4 text-sm font-medium text-slate-600 transition hover:bg-slate-100"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={saving || !from || !to}
              className="flex h-10 items-center gap-2 rounded-xl bg-brand-600 px-5 text-sm font-semibold text-white shadow-sm shadow-brand-600/20 transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving && <Loader2 className="size-4 animate-spin" />}
              {mode === 'create' ? 'Valider ce trajet' : 'Enregistrer'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
