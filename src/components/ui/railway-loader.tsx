import { cn } from "@/lib/cn";

interface RailwayLoaderProps {
  /** Compact variant for inline/route loading; full for the initial splash. */
  variant?: "full" | "inline";
  label?: string;
  className?: string;
}

/**
 * Branded RailWay BD loading indicator. Pure markup + CSS animations so it can
 * render on the server and respects `prefers-reduced-motion` via globals.css.
 */
export function RailwayLoader({
  variant = "full",
  label = "Loading RailWay BD",
  className,
}: RailwayLoaderProps) {
  const compact = variant === "inline";

  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className={cn(
        "flex flex-col items-center justify-center gap-5 text-center",
        compact ? "py-10" : "px-6",
        className,
      )}
    >
      <div className={cn("relative", compact ? "h-24 w-40" : "h-28 w-48")}>
        {/* glow */}
        <div
          aria-hidden="true"
          className="absolute inset-x-6 top-3 h-16 rounded-full bg-cyan-400/15 blur-2xl"
        />

        <svg
          viewBox="0 0 220 120"
          className="relative h-full w-full"
          aria-hidden="true"
          focusable="false"
        >
          <defs>
            <linearGradient id="rw-train-body" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#60A5FA" />
              <stop offset="100%" stopColor="#2563EB" />
            </linearGradient>
            <linearGradient id="rw-train-accent" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#67E8F9" />
              <stop offset="100%" stopColor="#38BDF8" />
            </linearGradient>
            <linearGradient id="rw-sweep" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#67E8F9" stopOpacity="0" />
              <stop offset="50%" stopColor="#67E8F9" stopOpacity="0.95" />
              <stop offset="100%" stopColor="#67E8F9" stopOpacity="0" />
            </linearGradient>
          </defs>

          {/* track */}
          <g strokeLinecap="round">
            <line x1="18" y1="96" x2="202" y2="96" stroke="#334155" strokeWidth="2.4" />
            <line x1="18" y1="104" x2="202" y2="104" stroke="#1E3A5F" strokeWidth="2.4" />
            <g stroke="#67E8F9" strokeOpacity="0.35" strokeWidth="2">
              <line x1="34" y1="90" x2="34" y2="110" />
              <line x1="58" y1="90" x2="58" y2="110" />
              <line x1="82" y1="90" x2="82" y2="110" />
              <line x1="106" y1="90" x2="106" y2="110" />
              <line x1="130" y1="90" x2="130" y2="110" />
              <line x1="154" y1="90" x2="154" y2="110" />
              <line x1="178" y1="90" x2="178" y2="110" />
            </g>
            {/* moving light sweep on track */}
            <g className="rw-loader-sweep">
              <rect x="18" y="94.5" width="70" height="3" rx="1.5" fill="url(#rw-sweep)" />
              <circle cx="53" cy="96" r="3.5" fill="#A5F3FC" fillOpacity="0.35" />
            </g>
          </g>

          {/* moving train group */}
          <g className="rw-loader-train">
            {/* forward light beam */}
            <path d="M176 68 L214 58 L214 86 Z" fill="#67E8F9" fillOpacity="0.08" />
            {/* speed lines */}
            <g className="rw-loader-speed" stroke="#67E8F9" strokeWidth="2.2" strokeLinecap="round">
              <line x1="18" y1="58" x2="36" y2="58" />
              <line x1="24" y1="68" x2="40" y2="68" />
              <line x1="14" y1="78" x2="30" y2="78" />
            </g>

            {/* body */}
            <path
              d="M58 42h78c10 0 18 8 18 18v12c0 8-6 14-14 14H64c-10 0-18-8-18-18V54c0-6.6 5.4-12 12-12Z"
              fill="url(#rw-train-body)"
            />
            {/* roof */}
            <path
              d="M76 42V34c0-4.4 3.6-8 8-8h30c4.4 0 8 3.6 8 8v8"
              fill="#1D4ED8"
            />
            {/* front nose */}
            <path d="M154 54h12c6 0 10 4 10 10v8c0 7.7-6.3 14-14 14h-8V54Z" fill="#3B82F6" />
            {/* windows */}
            <rect x="72" y="52" width="14" height="12" rx="3" fill="#DBEAFE" />
            <rect x="92" y="52" width="14" height="12" rx="3" fill="#DBEAFE" />
            <rect x="112" y="52" width="14" height="12" rx="3" fill="#DBEAFE" />
            <rect x="132" y="52" width="12" height="12" rx="3" fill="#DBEAFE" />
            {/* headlight */}
            <circle cx="167" cy="72" r="4.5" fill="#FEF08A" />
            <circle cx="167" cy="72" r="7" fill="#FEF08A" fillOpacity="0.18" />
            <circle cx="167" cy="72" r="11" fill="#67E8F9" fillOpacity="0.08" />
            {/* accent stripe */}
            <path d="M60 78h98" stroke="url(#rw-train-accent)" strokeWidth="3" strokeLinecap="round" />
            {/* coupler */}
            <rect x="48" y="70" width="8" height="5" rx="1.5" fill="#64748B" />

            {/* wheels */}
            <g className="rw-loader-wheel-a">
              <circle cx="82" cy="88" r="10" fill="#0B1B3D" stroke="#67E8F9" strokeWidth="2.2" />
              <circle cx="82" cy="88" r="3" fill="#67E8F9" />
              <line x1="82" y1="80" x2="82" y2="96" stroke="#67E8F9" strokeWidth="1.4" />
              <line x1="74" y1="88" x2="90" y2="88" stroke="#67E8F9" strokeWidth="1.4" />
            </g>
            <g className="rw-loader-wheel-b">
              <circle cx="132" cy="88" r="10" fill="#0B1B3D" stroke="#67E8F9" strokeWidth="2.2" />
              <circle cx="132" cy="88" r="3" fill="#67E8F9" />
              <line x1="132" y1="80" x2="132" y2="96" stroke="#67E8F9" strokeWidth="1.4" />
              <line x1="124" y1="88" x2="140" y2="88" stroke="#67E8F9" strokeWidth="1.4" />
            </g>
          </g>
        </svg>
      </div>

      <div className="space-y-1.5">
        <p
          className={cn(
            "font-semibold tracking-wide text-white",
            compact ? "text-sm" : "text-base",
          )}
        >
          <span className="text-white">RailWay </span>
          <span className="text-cyan-300">BD</span>
        </p>
        <p className={cn("text-slate-400", compact ? "text-xs" : "text-sm")}>
          {label}
        </p>
      </div>

      <div className="rw-loader-track" aria-hidden="true">
        <span className="rw-loader-track-fill" />
      </div>

      <span className="sr-only">{label}</span>
    </div>
  );
}
