'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { MapPin, Search, X } from 'lucide-react';
import type { Station } from '@/lib/types';
import { searchStations } from '@/lib/stations';

interface Props {
  label: string;
  hint?: string;
  stations: Station[];
  value: Station | null;
  onChange: (station: Station | null) => void;
  excludeId?: string;
  placeholder?: string;
  disabled?: boolean;
  emptyMessage?: string;
  badgeFn?: (station: Station) => string | null;
}

export function StationCombobox({
  label,
  hint,
  stations,
  value,
  onChange,
  excludeId,
  placeholder,
  disabled = false,
  emptyMessage,
  badgeFn,
}: Props) {
  const [query, setQuery] = useState(value?.name ?? '');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();
  const inputId = useId();

  const suggestions = useMemo(() => {
    const filtered = excludeId ? stations.filter((s) => s.id !== excludeId) : stations;
    return searchStations(filtered, query, 14);
  }, [stations, query, excludeId]);

  useEffect(() => {
    if (!open) setQuery(value?.name ?? '');
  }, [value, open]);

  useEffect(() => {
    setActive(0);
  }, [query, stations]);

  useEffect(() => {
    function onPointerDown(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, []);

  function select(station: Station) {
    onChange(station);
    setQuery(station.name);
    setOpen(false);
    inputRef.current?.blur();
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (disabled) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setOpen(true);
      setActive((i) => Math.min(suggestions.length - 1, i + 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setOpen(true);
      setActive((i) => Math.max(0, i - 1));
    } else if (event.key === 'Enter') {
      if (open && suggestions[active]) {
        event.preventDefault();
        select(suggestions[active]);
      }
    } else if (event.key === 'Escape') {
      setOpen(false);
    }
  }

  return (
    <div ref={rootRef} className="relative">
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <label htmlFor={inputId} className="block text-[13px] font-medium text-slate-700">
          {label}
        </label>
        {hint && <span className="text-[11.5px] font-medium text-slate-400">{hint}</span>}
      </div>
      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
        <input
          ref={inputRef}
          id={inputId}
          role="combobox"
          disabled={disabled}
          aria-label={label}
          aria-expanded={open && !disabled}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={open && suggestions[active] ? `${listId}-${suggestions[active].id}` : undefined}
          value={query}
          placeholder={placeholder ?? 'Rechercher une gare…'}
          onFocus={() => {
            if (!disabled) setOpen(true);
          }}
          onChange={(e) => {
            const next = e.target.value;
            setQuery(next);
            setOpen(true);
            if (value && next !== value.name) onChange(null);
          }}
          onKeyDown={handleKeyDown}
          className={`h-11 w-full rounded-xl border border-line pl-10 pr-10 text-sm outline-none transition placeholder:text-slate-400 ${
            disabled
              ? 'cursor-not-allowed bg-slate-50 text-slate-400'
              : 'bg-white text-ink focus:border-brand-500 focus:ring-4 focus:ring-brand-500/10'
          }`}
        />
        {query && !disabled && (
          <button
            type="button"
            aria-label="Effacer"
            onClick={() => {
              onChange(null);
              setQuery('');
              setOpen(true);
              inputRef.current?.focus();
            }}
            className="absolute right-2.5 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-md text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="size-3.5" />
          </button>
        )}
      </div>

      {open && !disabled && (
        <div
          id={listId}
          role="listbox"
          className="absolute left-0 right-0 top-[calc(100%+6px)] z-50 max-h-64 overflow-y-auto rounded-xl border border-line bg-white p-1.5 shadow-xl shadow-slate-900/10 animate-fade-in"
        >
          {suggestions.length === 0 ? (
            <p className="px-3 py-5 text-center text-sm text-slate-400">
              {emptyMessage ?? 'Aucune gare directe trouvée.'}
            </p>
          ) : (
            suggestions.map((station, index) => {
              const badge = badgeFn ? badgeFn(station) : null;
              return (
                <button
                  key={station.id}
                  id={`${listId}-${station.id}`}
                  type="button"
                  role="option"
                  aria-selected={index === active}
                  onMouseEnter={() => setActive(index)}
                  onClick={() => select(station)}
                  className={`flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left transition ${
                    index === active ? 'bg-brand-50' : 'hover:bg-slate-50'
                  }`}
                >
                  <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-slate-100 text-slate-500">
                    <MapPin className="size-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13.5px] font-medium text-ink">{station.name}</span>
                    <span className="block truncate text-[11.5px] text-slate-400">
                      {badge ? (
                        <span className="font-medium text-brand-600">{badge}</span>
                      ) : (
                        <>
                          {station.commune || 'France'}
                          {station.ridership > 0
                            ? ` · ${new Intl.NumberFormat('fr-FR').format(station.ridership)} voy./an`
                            : ''}
                        </>
                      )}
                    </span>
                  </span>
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
