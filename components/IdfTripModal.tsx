'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowUpDown,
  CalendarDays,
  CheckCircle2,
  Loader2,
  MapPin,
  Search,
  TrainFront,
  X,
} from 'lucide-react';
import { IDF_LINES, getIdfLine, type IDFLineDef } from '@/lib/idf-catalog';
import { normalizeText, searchStations } from '@/lib/stations';
import type { IDFStation, IdfMode } from '@/lib/types';

interface Props {
  open: boolean;
  stations: IDFStation[];
  onClose: () => void;
  onSubmit: (data: {
    fromId: string;
    toId: string;
    lineCode: string;
    date: string;
    trainType: IdfMode;
  }) => Promise<void>;
}

function todayLocal() {
  const d = new Date();
  const offset = d.getTimezoneOffset();
  return new Date(d.getTime() - offset * 60000).toISOString().slice(0, 10);
}

function LineBadge({
  line,
  selected = false,
  onClick,
  size = 'md',
}: {
  line: IDFLineDef;
  selected?: boolean;
  onClick?: () => void;
  size?: 'sm' | 'md' | 'lg';
}) {
  const isCircle = line.mode === 'METRO';
  const sizeClasses = {
    sm: 'h-6 min-w-6 text-[10.5px] px-1.5',
    md: 'h-8 min-w-8 text-[12px] px-2',
    lg: 'h-9 min-w-9 text-[13px] px-2.5',
  }[size];

  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center justify-center font-bold tracking-tight shadow-2xs transition active:scale-95 ${
        isCircle ? 'rounded-full' : 'rounded-lg'
      } ${sizeClasses} ${
        selected
          ? 'ring-2 ring-offset-2 ring-slate-900 scale-105 shadow-md'
          : 'opacity-85 hover:opacity-100 hover:scale-102'
      }`}
      style={{
        backgroundColor: line.color,
        color: line.textColor,
      }}
    >
      {line.shortName}
    </button>
  );
}

function IdfStationPicker({
  label,
  stations,
  value,
  onChange,
  placeholder,
  excludeId,
}: {
  label: string;
  stations: IDFStation[];
  value: IDFStation | null;
  onChange: (station: IDFStation | null) => void;
  placeholder?: string;
  excludeId?: string;
}) {
  const [query, setQuery] = useState(value?.name ?? '');
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const inputId = useId();

  const filteredStations = useMemo(() => {
    const list = excludeId ? stations.filter((s) => s.id !== excludeId) : stations;
    return searchStations(list, query, 12);
  }, [stations, query, excludeId]);

  useEffect(() => {
    if (!open) setQuery(value?.name ?? '');
  }, [value, open]);

  useEffect(() => {
    function onPointerDown(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, []);

  return (
    <div ref={rootRef} className="relative">
      <label htmlFor={inputId} className="block text-[12px] font-semibold text-slate-700">
        {label}
      </label>
      <div className="relative mt-1">
        <input
          id={inputId}
          type="text"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          placeholder={placeholder || 'Rechercher une station…'}
          className="h-10 w-full rounded-xl border border-line bg-white pl-9 pr-8 text-[13px] font-medium text-ink placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-500/10"
        />
        <Search className="pointer-events-none absolute left-3 top-3 size-4 text-slate-400" />
        {value && (
          <button
            type="button"
            onClick={() => {
              onChange(null);
              setQuery('');
            }}
            className="absolute right-2.5 top-2.5 grid size-5 place-items-center rounded-md text-slate-400 hover:text-slate-600"
          >
            <X className="size-3.5" />
          </button>
        )}
      </div>

      {open && (
        <div className="animate-fade-in absolute left-0 right-0 top-[calc(100%+4px)] z-50 max-h-56 overflow-y-auto rounded-xl border border-line bg-white p-1 shadow-xl">
          {filteredStations.length === 0 ? (
            <p className="px-3 py-2.5 text-center text-[12px] text-slate-400">Aucune station trouvée</p>
          ) : (
            filteredStations.map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => {
                  onChange(st);
                  setQuery(st.name);
                  setOpen(false);
                }}
                className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left transition ${
                  value?.id === st.id ? 'bg-brand-50 font-semibold text-brand-700' : 'hover:bg-slate-50 text-ink'
                }`}
              >
                <div className="min-w-0 pr-2">
                  <p className="truncate text-[12.5px]">{st.name}</p>
                  {st.commune && <p className="truncate text-[10.5px] text-slate-400">{st.commune}</p>}
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  {st.lines.slice(0, 3).map((code) => {
                    const l = getIdfLine(code);
                    if (!l) return null;
                    return (
                      <span
                        key={code}
                        className={`inline-flex items-center justify-center font-bold text-[9px] px-1 h-4 min-w-4 ${
                          l.mode === 'METRO' ? 'rounded-full' : 'rounded'
                        }`}
                        style={{ backgroundColor: l.color, color: l.textColor }}
                      >
                        {l.shortName}
                      </span>
                    );
                  })}
                  {st.lines.length > 3 && (
                    <span className="text-[10px] text-slate-400 font-medium">+{st.lines.length - 3}</span>
                  )}
                </div>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}

export function IdfTripModal({ open, stations, onClose, onSubmit }: Props) {
  const [selectedMode, setSelectedMode] = useState<IdfMode>('Métro');
  const [selectedLineCode, setSelectedLineCode] = useState<string>('METRO 1');
  const [from, setFrom] = useState<IDFStation | null>(null);
  const [to, setTo] = useState<IDFStation | null>(null);
  const [date, setDate] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Available lines for the current mode
  const modeLines = useMemo(
    () => IDF_LINES.filter((l) => l.modeLabel === selectedMode),
    [selectedMode],
  );

  const activeLine = useMemo(
    () => getIdfLine(selectedLineCode) || modeLines[0],
    [selectedLineCode, modeLines],
  );

  // Stations served by the active line
  const lineStations = useMemo(
    () => stations.filter((s) => s.lines.includes(activeLine.code)),
    [stations, activeLine],
  );

  useEffect(() => {
    if (!open) return;
    setError(null);
    setSaving(false);
    setDate('');
    setFrom(null);
    setTo(null);
  }, [open]);

  useEffect(() => {
    // If active line changes or mode changes, reset stations
    setFrom(null);
    setTo(null);
    setError(null);
  }, [selectedLineCode]);

  function handleModeSelect(mode: IdfMode) {
    setSelectedMode(mode);
    const firstLineOfMode = IDF_LINES.find((l) => l.modeLabel === mode);
    if (firstLineOfMode) setSelectedLineCode(firstLineOfMode.code);
  }

  function swap() {
    const temp = from;
    setFrom(to);
    setTo(temp);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!from || !to) {
      setError('Veuillez sélectionner une station de départ et d’arrivée.');
      return;
    }
    if (from.id === to.id) {
      setError('Les stations de départ et d’arrivée doivent être différentes.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await onSubmit({
        fromId: from.id,
        toId: to.id,
        lineCode: activeLine.code,
        date: date || todayLocal(),
        trainType: selectedMode,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de l’enregistrement du trajet.');
      setSaving(false);
    }
  }

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-end justify-center bg-night-950/45 p-0 backdrop-blur-sm sm:items-center sm:p-6">
      <div
        role="dialog"
        aria-modal="true"
        className="animate-scale-in w-full max-w-[540px] overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl"
      >
        {/* Header */}
        <div className="flex items-start justify-between border-b border-line px-6 py-4.5">
          <div className="flex items-center gap-3">
            <span
              className="grid size-10 place-items-center rounded-xl font-bold text-white shadow-sm"
              style={{ backgroundColor: activeLine.color, color: activeLine.textColor }}
            >
              {activeLine.shortName}
            </span>
            <div>
              <h2 className="text-[16px] font-semibold text-ink">Ajouter un trajet en Île-de-France</h2>
              <p className="text-[12px] text-muted">Réseau Métro, RER, Transilien & Tramway</p>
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
          {/* Mode selector */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <p className="text-[13px] font-medium text-slate-700">1. Mode de transport</p>
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {(['Métro', 'RER', 'Transilien', 'Tramway'] as IdfMode[]).map((mode) => {
                const selected = mode === selectedMode;
                return (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => handleModeSelect(mode)}
                    aria-pressed={selected}
                    className={`rounded-xl border py-2 text-center text-[12px] font-semibold transition ${
                      selected
                        ? 'border-brand-600 bg-brand-50 text-brand-700 shadow-2xs'
                        : 'border-line bg-white text-slate-600 hover:border-slate-300'
                    }`}
                  >
                    {mode}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Lines badges grid */}
          <div className="mt-4">
            <p className="mb-2 text-[12.5px] font-medium text-slate-700">
              2. Ligne empruntée ({modeLines.length} ligne{modeLines.length > 1 ? 's' : ''})
            </p>
            <div className="flex flex-wrap gap-2 rounded-xl border border-line bg-slate-50/60 p-2.5 max-h-32 overflow-y-auto">
              {modeLines.map((line) => (
                <LineBadge
                  key={line.code}
                  line={line}
                  selected={line.code === activeLine.code}
                  onClick={() => setSelectedLineCode(line.code)}
                />
              ))}
            </div>
          </div>

          {/* Stations Pickers */}
          <div className="mt-4 space-y-3">
            <div className="relative">
              <IdfStationPicker
                label="3. Station de départ"
                stations={lineStations}
                value={from}
                onChange={setFrom}
                placeholder={`Ex. station sur ${activeLine.name}`}
                excludeId={to?.id}
              />
            </div>

            <div className="flex justify-center -my-1">
              <button
                type="button"
                onClick={swap}
                disabled={!from && !to}
                title="Inverser le départ et l’arrivée"
                className="grid size-7 place-items-center rounded-full border border-line bg-white text-slate-400 shadow-2xs transition hover:border-brand-200 hover:text-brand-600 disabled:opacity-40"
              >
                <ArrowUpDown className="size-3.5" />
              </button>
            </div>

            <div className="relative">
              <IdfStationPicker
                label="4. Station d'arrivée (sans correspondance)"
                stations={lineStations}
                value={to}
                onChange={setTo}
                placeholder={`Ex. autre station sur ${activeLine.name}`}
                excludeId={from?.id}
              />
            </div>
          </div>

          {/* Date Picker */}
          <div className="mt-4">
            <label htmlFor="idf-trip-date" className="block text-[12px] font-semibold text-slate-700">
              5. Date du trajet (optionnel)
            </label>
            <div className="relative mt-1">
              <input
                id="idf-trip-date"
                type="date"
                max={todayLocal()}
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="h-10 w-full rounded-xl border border-line bg-white pl-9 pr-3 text-[13px] text-ink focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-500/10"
              />
              <CalendarDays className="pointer-events-none absolute left-3 top-3 size-4 text-slate-400" />
            </div>
          </div>

          {error && (
            <div className="mt-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50/80 p-3 text-[12px] text-rose-700">
              <AlertCircle className="mt-0.5 size-4 shrink-0 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          {/* Submit */}
          <div className="mt-5 flex items-center justify-end gap-2.5 border-t border-line pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="h-9.5 rounded-xl border border-line px-4 text-[13px] font-medium text-slate-600 transition hover:bg-slate-50"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={saving || !from || !to}
              className="flex h-9.5 items-center gap-2 rounded-xl px-4.5 text-[13px] font-semibold text-white shadow-sm transition disabled:opacity-50"
              style={{
                backgroundColor: activeLine.color,
                color: activeLine.textColor,
              }}
            >
              {saving ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  <span>Calcul du tracé…</span>
                </>
              ) : (
                <span>Ajouter ce trajet</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
