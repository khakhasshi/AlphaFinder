import type { FieldClock, SortType } from '../../contracts/api';

type Tone = 'emerald' | 'crimson' | 'amber' | 'cyan' | 'violet' | 'neutral';

const TONE_CLASSES: Record<Tone, string> = {
  emerald: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  crimson: 'bg-rose-50 text-rose-700 border-rose-200',
  amber: 'bg-amber-50 text-amber-700 border-amber-200',
  cyan: 'bg-blue-50 text-blue-700 border-blue-200',
  violet: 'bg-purple-50 text-purple-700 border-purple-200',
  neutral: 'bg-slate-100 text-slate-600 border-slate-200',
};

export function StatusBadge({
  children,
  tone = 'neutral',
  className = '',
}: {
  children: React.ReactNode;
  tone?: Tone;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded-full border whitespace-nowrap ${TONE_CLASSES[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

export function SortTypeBadge({ sort }: { sort: SortType }) {
  const tone: Tone =
    sort === 'AnchorInvariant' || sort === 'Scalar'
      ? 'emerald'
      : sort === 'AdjPrice' || sort === 'LogAdjPrice' || sort === 'AdjVolume'
        ? 'amber'
        : sort === 'Category'
          ? 'violet'
          : 'cyan';
  return <StatusBadge tone={tone}>{sort}</StatusBadge>;
}

export function ClockBadge({ clock }: { clock: FieldClock }) {
  const tone: Tone =
    clock === 'PRE_OPEN_T' ? 'emerald' : clock === 'OPEN_T' ? 'cyan' : 'amber';
  return <StatusBadge tone={tone}>{clock}</StatusBadge>;
}
