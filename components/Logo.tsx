import { TrainFront } from 'lucide-react';

export function Logo({ compact = false, light = false }: { compact?: boolean; light?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <span
        className={`grid size-9 place-items-center rounded-xl ${
          light ? 'bg-white/10 text-white ring-1 ring-white/15' : 'bg-brand-600 text-white shadow-sm shadow-brand-600/25'
        }`}
      >
        <TrainFront className="size-5" strokeWidth={2.2} />
      </span>
      {!compact && (
        <span className={`text-[17px] font-semibold tracking-tight ${light ? 'text-white' : 'text-ink'}`}>
          Rail<span className={light ? 'text-brand-200' : 'text-brand-600'}>Hunter</span>
        </span>
      )}
    </div>
  );
}
