"use client";

import { useRef, useState, type FormEvent } from "react";
import type { FieldErrors } from "@/lib/api-errors";
import type { RouteMutationInput, RouteRecord } from "@/types/route.types";
import type { StationRecord } from "@/types/station.types";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { PlusIcon, TrashIcon } from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { Select, type SelectOption } from "@/components/ui/select";
import {
  buildRoutePayload,
  createEmptyStop,
  draftsFromStops,
  validateRouteStops,
  type RouteStopDraft,
} from "@/components/routes/route-utils";

export interface RouteFormProps {
  initial?: RouteRecord | null;
  stations: StationRecord[];
  stationsLoading: boolean;
  stationsError: string | null;
  submitting: boolean;
  error: string | null;
  fieldErrors: FieldErrors;
  onSubmit: (input: RouteMutationInput) => void;
}

function stationOptionsFor(
  stations: StationRecord[],
  drafts: RouteStopDraft[],
  index: number,
): SelectOption[] {
  const currentId = drafts[index]?.stationId;
  const usedByOthers = new Set(
    drafts
      .filter((_, stopIndex) => stopIndex !== index)
      .map((draft) => draft.stationId)
      .filter(Boolean),
  );

  return stations
    .filter((station) => station._id === currentId || !usedByOthers.has(station._id))
    .map((station) => ({ value: station._id, label: `${station.name} (${station.code})` }));
}

export function RouteForm({
  initial,
  stations,
  stationsLoading,
  stationsError,
  submitting,
  error,
  fieldErrors,
  onSubmit,
}: RouteFormProps) {
  const [name, setName] = useState(initial?.name ?? "");
  const [code, setCode] = useState(initial?.code ?? "");
  const [isActive, setIsActive] = useState(initial?.isActive ?? true);
  const [totalDistanceKm, setTotalDistanceKm] = useState(
    initial?.totalDistanceKm === undefined ? "" : String(initial.totalDistanceKm),
  );
  const [stops, setStops] = useState<RouteStopDraft[]>(() =>
    draftsFromStops(initial?.stops ?? []),
  );
  const [clientErrors, setClientErrors] = useState<FieldErrors>({});
  const nextKey = useRef(1);

  const errors = { ...fieldErrors, ...clientErrors };
  const stationsUnavailable = stationsLoading || Boolean(stationsError);

  function updateStop(index: number, patch: Partial<RouteStopDraft>) {
    setStops((current) =>
      current.map((stop, stopIndex) => (stopIndex === index ? { ...stop, ...patch } : stop)),
    );
    setClientErrors({});
  }

  function addStop() {
    setStops((current) => [...current, createEmptyStop(`new-${nextKey.current++}`)]);
    setClientErrors({});
  }

  function removeStop(index: number) {
    setStops((current) => current.filter((_, stopIndex) => stopIndex !== index));
    setClientErrors({});
  }

  function moveStop(index: number, direction: -1 | 1) {
    setStops((current) => {
      const target = index + direction;
      if (target < 0 || target >= current.length) return current;
      const next = [...current];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
    setClientErrors({});
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const validation = validateRouteStops(stops);
    if (Object.keys(validation).length > 0) {
      setClientErrors(validation);
      return;
    }

    setClientErrors({});
    onSubmit(
      buildRoutePayload({
        name,
        code,
        isActive,
        totalDistanceKm,
        drafts: stops,
        initial,
      }),
    );
  }

  return (
    <form id="route-form" onSubmit={handleSubmit} className="space-y-5" noValidate>
      {error ? <Alert variant="error">{error}</Alert> : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <Input
          label="Route name"
          name="name"
          required
          minLength={2}
          maxLength={150}
          value={name}
          onChange={(event) => setName(event.target.value)}
          error={errors.name}
          placeholder="e.g. Dhaka - Chattogram"
          disabled={submitting}
        />
        <Input
          label="Route code"
          name="code"
          minLength={2}
          maxLength={20}
          value={code}
          onChange={(event) => setCode(event.target.value)}
          error={errors.code}
          hint="Optional, 2-20 characters, stored uppercase."
          placeholder="e.g. DAC-CTG"
          disabled={submitting}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Input
          label="Total distance (km)"
          name="totalDistanceKm"
          type="number"
          min={0}
          step="any"
          inputMode="decimal"
          value={totalDistanceKm}
          onChange={(event) => setTotalDistanceKm(event.target.value)}
          error={errors.totalDistanceKm}
          hint="Leave blank to derive it from the furthest stop distance."
          placeholder="e.g. 320"
          disabled={submitting}
        />

        <label className="flex items-start gap-3 self-start rounded-lg border border-white/10 bg-slate-950/40 px-3 py-2.5">
          <input
            type="checkbox"
            checked={isActive}
            onChange={(event) => setIsActive(event.target.checked)}
            disabled={submitting}
            className="mt-0.5 h-4 w-4 rounded border-white/20 bg-slate-900 text-blue-500 focus:ring-blue-500"
          />
          <span>
            <span className="block text-sm font-medium text-slate-200">Active</span>
            <span className="block text-xs text-slate-500">
              Inactive routes are kept for history but can be hidden from operations.
            </span>
          </span>
        </label>
      </div>

      <section className="space-y-3" aria-labelledby="route-stops-heading">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 id="route-stops-heading" className="text-sm font-semibold text-white">
              Station stops
            </h2>
            <p className="text-xs text-slate-500">
              Stops are saved in this order; the sequence is assigned automatically (1-N).
            </p>
          </div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={addStop}
            disabled={submitting || stationsUnavailable}
          >
            <PlusIcon className="h-4 w-4" />
            Add stop
          </Button>
        </div>

        {stationsError ? <Alert variant="error">{stationsError}</Alert> : null}
        {errors.stops ? <p className="text-xs text-red-400">{errors.stops}</p> : null}

        {stops.length === 0 ? (
          <p className="rounded-lg border border-dashed border-white/10 px-4 py-6 text-center text-sm text-slate-500">
            No stops yet. Add at least two stations to build the route.
          </p>
        ) : (
          <div className="space-y-3">
            {stops.map((stop, index) => (
              <div
                key={stop.key}
                className="rounded-xl border border-white/10 bg-slate-950/40 p-3 sm:p-4"
              >
                <div className="mb-3 flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Stop {index + 1}
                    <span className="ml-2 font-normal normal-case tracking-normal text-slate-500">
                      sequence {index + 1}
                    </span>
                  </h3>
                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => moveStop(index, -1)}
                      disabled={submitting || index === 0}
                      aria-label={`Move stop ${index + 1} up`}
                    >
                      ↑
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => moveStop(index, 1)}
                      disabled={submitting || index === stops.length - 1}
                      aria-label={`Move stop ${index + 1} down`}
                    >
                      ↓
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="text-red-400 hover:text-red-300"
                      onClick={() => removeStop(index)}
                      disabled={submitting}
                      aria-label={`Remove stop ${index + 1}`}
                    >
                      <TrashIcon className="h-4 w-4" />
                    </Button>
                  </div>
                </div>

                <div className="space-y-3">
                  <Select
                    label="Station"
                    name={`stop-${index}-station`}
                    value={stop.stationId}
                    onChange={(event) => updateStop(index, { stationId: event.target.value })}
                    options={stationOptionsFor(stations, stops, index)}
                    placeholder={
                      stationsLoading
                        ? "Loading stations…"
                        : stationsError
                          ? "Stations unavailable"
                          : "Select a station"
                    }
                    error={errors[`stops.${index}.stationId`]}
                    disabled={submitting || stationsUnavailable}
                  />

                  <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                    <Input
                      label="Distance (km)"
                      name={`stop-${index}-distance`}
                      type="number"
                      min={0}
                      step="any"
                      inputMode="decimal"
                      value={stop.distanceKm}
                      onChange={(event) => updateStop(index, { distanceKm: event.target.value })}
                      error={errors[`stops.${index}.distanceKm`]}
                      placeholder="0"
                      disabled={submitting}
                    />
                    <Input
                      label="Arrival offset (min)"
                      name={`stop-${index}-arrival`}
                      type="number"
                      min={0}
                      step={1}
                      inputMode="numeric"
                      value={stop.arrivalOffsetMinutes}
                      onChange={(event) =>
                        updateStop(index, { arrivalOffsetMinutes: event.target.value })
                      }
                      error={errors[`stops.${index}.arrivalOffsetMinutes`]}
                      placeholder="Optional"
                      disabled={submitting}
                    />
                    <Input
                      label="Departure offset (min)"
                      name={`stop-${index}-departure`}
                      type="number"
                      min={0}
                      step={1}
                      inputMode="numeric"
                      value={stop.departureOffsetMinutes}
                      onChange={(event) =>
                        updateStop(index, { departureOffsetMinutes: event.target.value })
                      }
                      error={errors[`stops.${index}.departureOffsetMinutes`]}
                      placeholder="Optional"
                      disabled={submitting}
                    />
                    <Input
                      label="Halt (min)"
                      name={`stop-${index}-halt`}
                      type="number"
                      min={0}
                      step={1}
                      inputMode="numeric"
                      value={stop.haltMinutes}
                      onChange={(event) => updateStop(index, { haltMinutes: event.target.value })}
                      error={errors[`stops.${index}.haltMinutes`]}
                      placeholder="Optional"
                      disabled={submitting}
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </form>
  );
}
