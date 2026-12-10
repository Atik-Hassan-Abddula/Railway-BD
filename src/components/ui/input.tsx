import type { InputHTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/cn";

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string;
  hint?: string;
  /** Optional control rendered inside the field, e.g. a password toggle. */
  trailing?: ReactNode;
}

export function Input({ label, error, hint, id, className, trailing, ...props }: InputProps) {
  const inputId = id ?? props.name;
  const describedBy = inputId
    ? error
      ? `${inputId}-error`
      : hint
        ? `${inputId}-hint`
        : undefined
    : undefined;

  return (
    <div className="space-y-1.5">
      <label htmlFor={inputId} className="block text-sm font-medium text-slate-200">
        {label}
      </label>
      <div className="relative">
        <input
          id={inputId}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={cn(
            "h-10 w-full rounded-lg border bg-slate-950/60 px-3 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 disabled:cursor-not-allowed disabled:opacity-60",
            error
              ? "border-red-500/60 focus:ring-red-500/40"
              : "border-white/10 focus:border-blue-500/60 focus:ring-blue-500/30",
            trailing ? "pr-16" : undefined,
            className,
          )}
          {...props}
        />
        {trailing ? (
          <span className="absolute inset-y-0 right-2 flex items-center">{trailing}</span>
        ) : null}
      </div>
      {error ? (
        <p id={describedBy} className="text-xs text-red-400">
          {error}
        </p>
      ) : hint ? (
        <p id={describedBy} className="text-xs text-slate-500">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
