"use client";

import { AnalyticsEmptyState } from "@/components/analytics/analytics-states";
import {
  formatAxisNumber,
  formatDateKey,
  formatDateKeyShort,
} from "@/components/analytics/analytics-utils";

const WIDTH = 380;
const HEIGHT = 200;
const PADDING = { top: 14, right: 10, bottom: 30, left: 54 };
const PLOT_WIDTH = WIDTH - PADDING.left - PADDING.right;
const PLOT_HEIGHT = HEIGHT - PADDING.top - PADDING.bottom;
const BASELINE = PADDING.top + PLOT_HEIGHT;

export interface TrendChartPoint {
  dateKey: string;
  primary: number;
  secondary?: number;
}

export interface TrendChartProps {
  title: string;
  description: string;
  points: TrendChartPoint[];
  primaryLabel: string;
  secondaryLabel?: string;
  primaryColor: string;
  valueFormatter: (value: number) => string;
  emptyMessage: string;
  footnote?: string;
  /** Unique SVG gradient id; one chart instance per page. */
  gradientId: string;
}

function linePath(values: number[], xFor: (index: number) => number, yFor: (value: number) => number) {
  return values
    .map((value, index) => `${index === 0 ? "M" : "L"}${xFor(index).toFixed(2)} ${yFor(value).toFixed(2)}`)
    .join(" ");
}

export function TrendChart({
  title,
  description,
  points,
  primaryLabel,
  secondaryLabel,
  primaryColor,
  valueFormatter,
  emptyMessage,
  footnote,
  gradientId,
}: TrendChartProps) {
  if (points.length === 0) {
    return (
      <article className="rounded-xl border border-white/10 bg-slate-900/60 p-5">
        <h3 className="text-sm font-semibold text-white">{title}</h3>
        <p className="mt-1 text-xs text-slate-400">{description}</p>
        <div className="mt-4">
          <AnalyticsEmptyState message={emptyMessage} />
        </div>
      </article>
    );
  }

  const primaryValues = points.map((point) => Math.max(0, point.primary));
  const secondaryValues = points.map((point) => Math.max(0, point.secondary ?? 0));
  const allValues = [...primaryValues, ...secondaryValues];
  const dataMax = Math.max(0, ...allValues);
  const scaleMax = dataMax > 0 ? dataMax : 1;

  const xFor = (index: number): number =>
    points.length === 1
      ? PADDING.left + PLOT_WIDTH / 2
      : PADDING.left + (index / (points.length - 1)) * PLOT_WIDTH;
  const yFor = (value: number): number =>
    PADDING.top + PLOT_HEIGHT - (Math.max(0, value) / scaleMax) * PLOT_HEIGHT;

  const primaryPath = linePath(primaryValues, xFor, yFor);
  const areaPath = `${primaryPath} L${xFor(points.length - 1).toFixed(2)} ${BASELINE} L${xFor(0).toFixed(2)} ${BASELINE} Z`;
  const secondaryPath = secondaryLabel ? linePath(secondaryValues, xFor, yFor) : null;
  // Legacy records without a date land in the UNKNOWN bucket, which sorts last.
  const latest =
    [...points].reverse().find((point) => point.dateKey !== "UNKNOWN") ??
    points[points.length - 1];

  const tickFractions = dataMax > 0 ? [1, 0.5, 0] : [0];
  const labelIndices =
    points.length === 1
      ? [0]
      : points.length === 2
        ? [0, 1]
        : [0, Math.floor((points.length - 1) / 2), points.length - 1];
  const uniqueLabelIndices = [...new Set(labelIndices)];
  const showEveryPoint = points.length <= 31;

  const rangeLabel = `${formatDateKey(points[0].dateKey)} to ${formatDateKey(
    points[points.length - 1].dateKey,
  )}`;
  const ariaLabel = `${title}. ${points.length} daily ${
    points.length === 1 ? "bucket" : "buckets"
  } from ${rangeLabel}. Latest ${primaryLabel}: ${valueFormatter(latest.primary)}.`;

  return (
    <article className="flex h-full flex-col rounded-xl border border-white/10 bg-slate-900/60 p-5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-white">{title}</h3>
          <p className="mt-1 text-xs text-slate-400">{description}</p>
        </div>
        <div className="shrink-0 sm:text-right">
          <p className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
            Latest
          </p>
          <p className="mt-0.5 text-sm font-semibold text-slate-100 tabular-nums">
            {valueFormatter(latest.primary)}
          </p>
          <p className="text-[10px] text-slate-400">{formatDateKey(latest.dateKey)}</p>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        className="mt-4 h-auto w-full"
        role="img"
        aria-label={ariaLabel}
      >
        <title>{title}</title>
        <desc>{ariaLabel}</desc>
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={primaryColor} stopOpacity={0.3} />
            <stop offset="100%" stopColor={primaryColor} stopOpacity={0} />
          </linearGradient>
        </defs>

        {tickFractions.map((fraction) => {
          const y = PADDING.top + PLOT_HEIGHT - fraction * PLOT_HEIGHT;
          return (
            <g key={fraction}>
              <line
                x1={PADDING.left}
                y1={y}
                x2={WIDTH - PADDING.right}
                y2={y}
                stroke="currentColor"
                className="text-slate-500/30"
                strokeWidth={1}
              />
              <text
                x={PADDING.left - 8}
                y={y + 3.5}
                textAnchor="end"
                fontSize={10}
                className="fill-slate-500"
              >
                {formatAxisNumber(dataMax * fraction)}
              </text>
            </g>
          );
        })}

        <path d={areaPath} fill={`url(#${gradientId})`} />
        <path
          d={primaryPath}
          fill="none"
          stroke={primaryColor}
          strokeWidth={2.2}
          strokeLinejoin="round"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
        {secondaryPath ? (
          <path
            d={secondaryPath}
            fill="none"
            stroke="currentColor"
            className="text-slate-400"
            strokeWidth={1.6}
            strokeDasharray="4 4"
            strokeLinejoin="round"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
        ) : null}

        {points.map((point, index) => {
          if (!showEveryPoint && index !== points.length - 1) return null;
          return (
            <circle
              key={`${point.dateKey}-${index}`}
              cx={xFor(index)}
              cy={yFor(point.primary)}
              r={index === points.length - 1 ? 3 : 2}
              fill={primaryColor}
              stroke="#0f172a"
              strokeWidth={index === points.length - 1 ? 1.5 : 0}
            >
              <title>
                {`${formatDateKey(point.dateKey)} · ${primaryLabel}: ${valueFormatter(
                  point.primary,
                )}${
                  secondaryLabel && point.secondary !== undefined
                    ? ` · ${secondaryLabel}: ${valueFormatter(point.secondary)}`
                    : ""
                }`}
              </title>
            </circle>
          );
        })}

        {uniqueLabelIndices.map((index) => {
          const point = points[index];
          const anchor =
            index === 0 ? "start" : index === points.length - 1 ? "end" : "middle";
          return (
            <text
              key={`label-${point.dateKey}-${index}`}
              x={xFor(index)}
              y={HEIGHT - 8}
              textAnchor={anchor}
              fontSize={10}
              className="fill-slate-500"
            >
              {formatDateKeyShort(point.dateKey)}
            </text>
          );
        })}
      </svg>

      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-400">
        <span className="inline-flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className="h-0.5 w-4 rounded-full"
            style={{ backgroundColor: primaryColor }}
          />
          {primaryLabel}
        </span>
        {secondaryLabel ? (
          <span className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="w-4 border-t border-dashed border-slate-500"
            />
            {secondaryLabel}
          </span>
        ) : null}
      </div>
      {footnote ? <p className="mt-2 text-[11px] leading-5 text-slate-400">{footnote}</p> : null}

      <table className="sr-only">
        <caption>{`${title} by Asia/Dhaka date`}</caption>
        <thead>
          <tr>
            <th scope="col">Date</th>
            <th scope="col">{primaryLabel}</th>
            {secondaryLabel ? <th scope="col">{secondaryLabel}</th> : null}
          </tr>
        </thead>
        <tbody>
          {points.map((point, index) => (
            <tr key={`table-${point.dateKey}-${index}`}>
              <th scope="row">{formatDateKey(point.dateKey)}</th>
              <td>{valueFormatter(point.primary)}</td>
              {secondaryLabel ? (
                <td>
                  {point.secondary === undefined
                    ? "—"
                    : valueFormatter(point.secondary)}
                </td>
              ) : null}
            </tr>
          ))}
        </tbody>
      </table>
    </article>
  );
}
