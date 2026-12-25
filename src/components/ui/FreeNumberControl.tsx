import React from 'react';
import { Minus, Plus, Infinity as InfinityIcon } from 'lucide-react';

interface FreeNumberControlProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  disabled?: boolean;
  allowUnlimited?: boolean;
  unlimitedLabel?: string;
  presets?: Array<{ label: string; value: number }>;
  onChange: (next: number) => void;
}

export const FreeNumberControl: React.FC<FreeNumberControlProps> = ({
  label,
  value,
  min,
  max,
  step = 1,
  unit = '',
  disabled = false,
  allowUnlimited = false,
  unlimitedLabel = 'Sans chrono',
  presets,
  onChange,
}) => {
  const isUnlimited = allowUnlimited && value === 0;
  const clamped = (n: number) => Math.min(max, Math.max(min, Math.round(n)));

  const handleStep = (delta: number) => {
    if (disabled) return;
    if (isUnlimited) {
      onChange(min);
      return;
    }
    onChange(clamped(value + delta));
  };

  return (
    <div className="space-y-2 rounded-xl border border-[#2C3354] bg-[#131628] p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-[#9AA4C7]">
          {label}
        </span>

        <div className="flex items-center gap-2">
          {allowUnlimited && (
            <button
              type="button"
              disabled={disabled}
              onClick={() => onChange(isUnlimited ? Math.max(min, Math.min(max, 45)) : 0)}
              className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition ${
                isUnlimited
                  ? 'border-[#34D399] bg-[#34D399]/15 text-[#34D399]'
                  : 'border-[#2C3354] bg-[#202540] text-[#9AA4C7] hover:text-white'
              } disabled:opacity-50`}
            >
              <InfinityIcon className="h-3.5 w-3.5" />
              {unlimitedLabel}
            </button>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={disabled || (!isUnlimited && value <= min)}
          onClick={() => handleStep(-step)}
          aria-label={`Diminuer ${label}`}
          className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[#2C3354] bg-[#202540] text-white transition hover:border-[#F5B841]/60 active:scale-95 disabled:opacity-40"
        >
          <Minus className="h-5 w-5" />
        </button>

        <div className="relative flex-1 min-w-[78px]">
          {isUnlimited ? (
            <div className="flex h-12 w-full items-center justify-center rounded-xl border border-[#34D399]/40 bg-[#34D399]/10 text-sm font-bold text-[#34D399]">
              ∞ {unlimitedLabel}
            </div>
          ) : (
            <div className="flex h-12 items-center justify-center rounded-xl border border-[#2C3354] bg-[#171B30] px-2">
              <input
                type="number"
                inputMode="numeric"
                min={min}
                max={max}
                step={step}
                disabled={disabled}
                value={value}
                onChange={(e) => {
                  const n = Number(e.target.value);
                  if (Number.isFinite(n) && e.target.value !== '') {
                    onChange(clamped(n));
                  }
                }}
                onBlur={(e) => {
                  const n = Number(e.target.value);
                  if (!Number.isFinite(n) || e.target.value === '') {
                    onChange(min);
                  } else {
                    onChange(clamped(n));
                  }
                }}
                className="w-16 bg-transparent text-center font-mono text-lg font-bold tabular-nums text-white focus:outline-none disabled:opacity-60"
              />
              {unit && (
                <span className="ml-0.5 text-sm font-semibold text-[#9AA4C7]">{unit}</span>
              )}
            </div>
          )}
        </div>

        <button
          type="button"
          disabled={disabled || (!isUnlimited && value >= max)}
          onClick={() => handleStep(step)}
          aria-label={`Augmenter ${label}`}
          className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[#2C3354] bg-[#202540] text-white transition hover:border-[#F5B841]/60 active:scale-95 disabled:opacity-40"
        >
          <Plus className="h-5 w-5" />
        </button>
      </div>

      {!isUnlimited && (
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          disabled={disabled}
          value={value}
          onChange={(e) => onChange(clamped(Number(e.target.value)))}
          className="h-2 w-full cursor-pointer appearance-none rounded-full bg-[#2C3354] accent-[#F5B841] disabled:cursor-not-allowed disabled:opacity-50"
        />
      )}

      {presets && presets.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pt-0.5">
          {presets.map((p) => {
            const active = value === p.value;
            return (
              <button
                key={p.label}
                type="button"
                disabled={disabled}
                onClick={() => onChange(p.value)}
                className={`min-h-[40px] rounded-lg border px-3 text-xs font-semibold transition disabled:opacity-50 ${
                  active
                    ? 'border-[#F5B841] bg-[#F5B841]/15 text-[#F5B841]'
                    : 'border-[#2C3354] bg-[#171B30] text-[#9AA4C7] hover:text-white'
                }`}
              >
                {p.label}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
