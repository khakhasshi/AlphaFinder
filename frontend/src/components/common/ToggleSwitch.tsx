interface ToggleSwitchProps {
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
  label?: string;
  description?: string;
}

export function ToggleSwitch({
  checked,
  disabled = false,
  onChange,
  label,
  description,
}: ToggleSwitchProps) {
  return (
    <label
      className={`inline-flex items-center justify-between gap-3 select-none ${
        disabled ? 'opacity-45 cursor-not-allowed' : 'cursor-pointer'
      }`}
    >
      {(label || description) && (
        <div className="min-w-0">
          {label && <div className="text-[12px] font-medium text-[#1D2129] truncate">{label}</div>}
          {description && (
            <div className="text-[11px] text-[#86909C] truncate">{description}</div>
          )}
        </div>
      )}
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => !disabled && onChange(!checked)}
        className={`relative inline-flex h-[20px] w-[36px] shrink-0 items-center rounded-full transition-colors duration-150 ${
          checked ? 'bg-[#1664FF]' : 'bg-[#CBD5E1]'
        }`}
      >
        <span
          className={`inline-block h-[16px] w-[16px] transform rounded-full bg-white shadow-sm transition-transform duration-150 ${
            checked ? 'translate-x-[18px]' : 'translate-x-[2px]'
          }`}
        />
      </button>
    </label>
  );
}
