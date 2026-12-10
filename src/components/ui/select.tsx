import type { SelectHTMLAttributes } from "react";
import { cn } from "@/lib/cn";

export interface SelectOption {
  value: string;
  label: string;
}

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label: string;
  options: SelectOption[];
  placeholder?: string;
  error?: string;
}

export function Select({
  label,
  options,
  placeholder,
  error,
  id,
  className,
  ...props
}: SelectProps) {
  const selectId = id ?? props.name;
  const describedBy = selectId && error ? `${selectId}-error` : undefined;

  return (
    <div className="space-y-1.5">
      <label htmlFor={selectId} className="block text-sm font-medium text-slate-200">
        {label}
      </label>
      <select
        id={selectId}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={cn(
          "h-10 w-full rounded-lg border bg-slate-950/60 px-3 text-sm text-slate-100 focus:outline-none focus:ring-2 disabled:cursor-not-allowed disabled:opacity-60",
          error
            ? "border-red-500/60 focus:ring-red-500/40"
            : "border-white/10 focus:border-blue-500/60 focus:ring-blue-500/30",
          className,
        )}
        {...props}
      >
        {placeholder ? <option value="">{placeholder}</option> : null}
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      {error ? (
        <p id={describedBy} className="text-xs text-red-400">
          {error}
        </p>
      ) : null}
    </div>
  );
}
