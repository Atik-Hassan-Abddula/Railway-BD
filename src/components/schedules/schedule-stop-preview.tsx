import { Badge } from "@/components/ui/badge";
import {
  formatScheduleDateTime,
  type StopTimePreview,
} from "@/components/schedules/schedule-utils";

export interface ScheduleStopPreviewProps {
  stops: StopTimePreview[];
  stationNames: Map<string, string>;
  routeMinutes: number | null;
}

function offsetLabel(offset: number | null): string {
  return offset === null ? "" : `+${offset} min`;
}

function describeTime(offset: number | null, iso: string | null): string {
  if (offset === null) return "Not provided";
  if (!iso) return `${offsetLabel(offset)} · set departure to preview`;
  return `${formatScheduleDateTime(iso)} (${offsetLabel(offset)})`;
}

export function ScheduleStopPreview({
  stops,
  stationNames,
  routeMinutes,
}: ScheduleStopPreviewProps) {
  return (
    <div className="rounded-xl border border-white/10 bg-slate-950/40 p-3 sm:p-4">
      <div className="flex flex-col gap-1 border-b border-white/10 pb-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs font-medium text-slate-300">
          {stops.length} {stops.length === 1 ? "stop" : "stops"}
        </p>
        <p className="text-xs text-slate-500">
          {routeMinutes === null
            ? "Route has no timing offsets"
            : `Route duration: ${routeMinutes} min`}
        </p>
      </div>

      {stops.length === 0 ? (
        <p className="py-6 text-center text-sm text-slate-500">
          Select a route to preview its station stops.
        </p>
      ) : (
        <ol className="mt-3 space-y-2">
          {stops.map((stop, index) => (
            <li
              key={`${stop.stationId}-${stop.sequence}`}
              className="rounded-lg border border-white/5 bg-slate-900/50 p-3"
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Stop {index + 1}
                </span>
                <span className="text-sm font-medium text-white">
                  {stationNames.get(stop.stationId) ?? "Unknown station"}
                </span>
                {stop.isFirst ? <Badge tone="blue">Departure</Badge> : null}
                {stop.isLast ? <Badge tone="green">Arrival</Badge> : null}
              </div>

              <dl className="mt-2 grid gap-2 text-xs sm:grid-cols-2">
                <div>
                  <dt className="text-slate-500">Arrival</dt>
                  <dd className="mt-0.5 text-slate-300">
                    {describeTime(stop.arrivalOffsetMinutes, stop.arrivalAt)}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Departure</dt>
                  <dd className="mt-0.5 text-slate-300">
                    {describeTime(stop.departureOffsetMinutes, stop.departureAt)}
                  </dd>
                </div>
              </dl>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
