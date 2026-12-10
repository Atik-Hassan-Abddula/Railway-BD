import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export type BadgeTone = "blue" | "green" | "amber" | "red" | "slate";

const TONES: Record<BadgeTone, string> = {
  blue: "bg-blue-500/10 text-blue-300 ring-blue-500/20",
  green: "bg-emerald-500/10 text-emerald-300 ring-emerald-500/20",
  amber: "bg-amber-500/10 text-amber-300 ring-amber-500/20",
  red: "bg-red-500/10 text-red-300 ring-red-500/20",
  slate: "bg-slate-500/10 text-slate-300 ring-slate-500/20",
};

export function Badge({
  tone = "slate",
  children,
  className,
}: {
  tone?: BadgeTone;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset",
        TONES[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}
