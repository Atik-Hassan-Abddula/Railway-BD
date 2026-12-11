"use client";

import { useState } from "react";
import type { PublicCoachMap, PublicSeatStatus } from "@/types/public-search.types";
import { cn } from "@/lib/cn";

const STATUS_LABELS: Record<PublicSeatStatus, string> = {
  AVAILABLE: "Available",
  HELD: "Held",
  CONFIRMED: "Booked",
  UNAVAILABLE: "Unavailable",
};

const STATUS_STYLES: Record<PublicSeatStatus, string> = {
  AVAILABLE:
    "border-emerald-500/30 bg-emerald-500/10 text-emerald-200 hover:bg-emerald-500/20",
  HELD: "border-amber-500/25 bg-amber-500/10 text-amber-200/70",
  CONFIRMED: "border-slate-600/40 bg-slate-700/30 text-slate-500",
  UNAVAILABLE: "border-white/5 bg-slate-900/60 text-slate-600",
};

export interface SeatMapProps {
  coaches: PublicCoachMap[];
  selectedSeatIds?: string[];
  onToggleSeat?: (seatId: string) => void;
  maxSeats?: number;
  readOnly?: boolean;
  /** Per-passenger fare by coach class, when the backend published one. */
  faresByCoachType?: Record<string, number | null>;
}

export function SeatMap({
  coaches,
  selectedSeatIds = [],
  onToggleSeat,
  maxSeats = 6,
  readOnly = false,
  faresByCoachType = {},
}: SeatMapProps) {
  const [coachId, setCoachId] = useState<string | null>(null);
  const activeCoach =
    coaches.find((coach) => coach._id === coachId) ??
    coaches.find((coach) => coach.seats.length > 0) ??
    coaches[0];

  if (coaches.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-white/10 p-6 text-center text-sm text-slate-400">
        No coaches are configured for this train.
      </p>
    );
  }

  const selected = new Set(selectedSeatIds);
  const atLimit = selectedSeatIds.length >= maxSeats;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Coaches">
        {coaches.map((coach) => {
          const available = coach.seats.filter((seat) => seat.status === "AVAILABLE").length;
          const active = coach._id === activeCoach?._id;
          const fare = faresByCoachType[coach.coachType];
          return (
            <button
              key={coach._id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setCoachId(coach._id)}
              className={cn(
                "rounded-lg border px-3 py-2 text-left text-xs transition-colors",
                active
                  ? "border-blue-500/40 bg-blue-500/10 text-blue-200"
                  : "border-white/10 bg-slate-900/60 text-slate-300 hover:border-white/20",
              )}
            >
              <span className="block text-sm font-semibold">{coach.code}</span>
              <span className="block text-[11px] text-slate-400">
                {coach.coachType.replaceAll("_", " ")} · {available} free
                {typeof fare === "number" ? ` · BDT ${fare}` : ""}
              </span>
            </button>
          );
        })}
      </div>

      {activeCoach ? (
        <div className="rounded-xl border border-white/10 bg-slate-950/40 p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-medium text-white">
              Coach {activeCoach.code}{" "}
              <span className="text-xs font-normal text-slate-400">
                ({activeCoach.coachType.replaceAll("_", " ")})
              </span>
            </p>
            {readOnly ? null : (
              <p className="text-xs text-slate-500">
                {selectedSeatIds.length}/{maxSeats} seats selected
              </p>
            )}
          </div>

          {activeCoach.seats.length === 0 ? (
            <p className="text-sm text-slate-400">No active seats in this coach.</p>
          ) : (
            <div className="grid grid-cols-4 gap-2 sm:grid-cols-6 md:grid-cols-8">
              {activeCoach.seats.map((seat) => {
                const isSelected = selected.has(seat._id);
                const selectable =
                  !readOnly && seat.status === "AVAILABLE" && (!atLimit || isSelected);
                return (
                  <button
                    key={seat._id}
                    type="button"
                    disabled={!selectable && !isSelected}
                    aria-pressed={isSelected}
                    aria-label={`Seat ${seat.seatNumber}, ${STATUS_LABELS[seat.status]}${
                      isSelected ? ", selected" : ""
                    }${
                      typeof faresByCoachType[activeCoach.coachType] === "number"
                        ? `, BDT ${faresByCoachType[activeCoach.coachType]}`
                        : ""
                    }`}
                    onClick={() => onToggleSeat?.(seat._id)}
                    className={cn(
                      "flex h-10 flex-col items-center justify-center rounded-lg border text-xs font-medium transition-colors",
                      isSelected
                        ? "border-blue-400 bg-blue-500/25 text-blue-100 ring-1 ring-inset ring-blue-400"
                        : STATUS_STYLES[seat.status],
                      !selectable && !isSelected ? "cursor-not-allowed" : "cursor-pointer",
                    )}
                  >
                    <span>{seat.seatNumber}</span>
                    <span className="text-[9px] uppercase tracking-wide opacity-70">
                      {isSelected ? "Selected" : STATUS_LABELS[seat.status]}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      ) : null}

      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-400">
        <li className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500/50" /> Available
        </li>
        <li className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-amber-500/50" /> Held
        </li>
        <li className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-slate-600" /> Booked
        </li>
        <li className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-blue-500" /> Your selection
        </li>
      </ul>
    </div>
  );
}
