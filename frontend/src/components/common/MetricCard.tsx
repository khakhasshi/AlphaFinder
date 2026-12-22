interface MetricCardProps {
  label: string;
  value: string;
  sub?: string;
  tone?: 'default' | 'positive' | 'negative' | 'cyan' | 'amber';
  compact?: boolean;
}

const VALUE_COLOR: Record<NonNullable<MetricCardProps['tone']>, string> = {
  default: 'text-[#1D2129]',
  positive: 'text-[#009A29]',
  negative: 'text-[#CB2634]',
  cyan: 'text-[#1664FF]',
  amber: 'text-[#D25F00]',
};

export function MetricCard({
  label,
  value,
  sub,
  tone = 'default',
  compact = false,
}: MetricCardProps) {
  return (
    <div
      className={`enterprise-card flex flex-col justify-between transition-shadow hover:shadow-sm ${
        compact ? 'px-3.5 py-2.5' : 'px-4 py-3.5'
      }`}
    >
      <div className="text-[12px] font-medium text-[#6B7785] truncate">{label}</div>
      <div
        className={`font-mono tabular-nums font-semibold tracking-tight mt-1 ${
          compact ? 'text-[18px]' : 'text-[22px]'
        } ${VALUE_COLOR[tone]}`}
      >
        {value}
      </div>
      {sub && (
        <div className="text-[11px] text-[#86909C] tabular-nums mt-1 truncate">{sub}</div>
      )}
    </div>
  );
}
