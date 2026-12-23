'use client';

export interface SettingsNumberFieldProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  disabled?: boolean;
  on_change: (next_val: number) => void;
}

export function SettingsNumberField({
  label,
  value,
  min,
  max,
  step = 1,
  disabled = false,
  on_change,
}: SettingsNumberFieldProps) {
  return (
    <div>
      <label className="block text-xs font-medium text-secondary">
        {label}
      </label>
      <input
        type="number"
        required
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        value={value}
        onChange={(e) => on_change(Number(e.target.value))}
        className="mt-1.5 w-full rounded-lg border border-surface-border bg-surface px-3 py-2 text-sm text-white outline-none transition focus:border-primary disabled:opacity-60"
      />
    </div>
  );
}
