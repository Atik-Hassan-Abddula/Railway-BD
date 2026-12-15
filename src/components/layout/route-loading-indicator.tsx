"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { RailwayLoader } from "@/components/ui/railway-loader";

function isModifiedClick(event: MouseEvent): boolean {
  return (
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey ||
    event.button !== 0
  );
}

function shouldShowForAnchor(anchor: HTMLAnchorElement, event: MouseEvent): boolean {
  if (isModifiedClick(event)) return false;
  if (event.defaultPrevented) return false;
  if (anchor.target && anchor.target !== "_self") return false;
  if (anchor.hasAttribute("download")) return false;

  const hrefAttr = anchor.getAttribute("href");
  if (!hrefAttr || hrefAttr.startsWith("#")) return false;
  if (hrefAttr.startsWith("mailto:") || hrefAttr.startsWith("tel:")) return false;

  const nextUrl = new URL(anchor.href, window.location.href);
  const currentUrl = new URL(window.location.href);

  if (nextUrl.origin !== currentUrl.origin) return false;

  const samePath = nextUrl.pathname === currentUrl.pathname;
  const sameSearch = nextUrl.search === currentUrl.search;
  if (samePath && sameSearch) return false;

  return true;
}

/**
 * Global route-transition indicator for App Router navigations.
 * Shows a branded overlay when an internal link navigation starts and hides
 * automatically when the route (pathname/search params) changes. A safety
 * timeout prevents a stuck overlay if no navigation occurs.
 */
export function RouteLoadingIndicator() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const routeKey = `${pathname}?${searchParams.toString()}`;
  const [pendingForKey, setPendingForKey] = useState<string | null>(null);
  const safetyTimerRef = useRef<number | null>(null);

  const pending = pendingForKey !== null && pendingForKey !== routeKey;

  useEffect(() => {
    const clearSafetyTimer = () => {
      if (safetyTimerRef.current !== null) {
        window.clearTimeout(safetyTimerRef.current);
        safetyTimerRef.current = null;
      }
    };

    const handleClick = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      const anchor = target?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!anchor) return;
      if (!shouldShowForAnchor(anchor, event)) return;

      setPendingForKey(`${window.location.pathname}?${window.location.search}`);
      clearSafetyTimer();
      // Safety net only: never leave the overlay stuck if navigation is cancelled.
      safetyTimerRef.current = window.setTimeout(() => {
        setPendingForKey(null);
        safetyTimerRef.current = null;
      }, 8000);
    };

    const handlePageShow = () => {
      setPendingForKey(null);
      clearSafetyTimer();
    };

    document.addEventListener("click", handleClick, true);
    window.addEventListener("pageshow", handlePageShow);
    return () => {
      document.removeEventListener("click", handleClick, true);
      window.removeEventListener("pageshow", handlePageShow);
      clearSafetyTimer();
    };
  }, []);

  if (!pending) return null;

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/55 backdrop-blur-[2px]"
      aria-hidden="true"
    >
      <div className="rounded-2xl border border-white/10 bg-slate-950/90 px-6 py-5 shadow-2xl shadow-black/40 ring-1 ring-cyan-400/10">
        <RailwayLoader variant="inline" label="Taking you to the next stop..." />
      </div>
    </div>
  );
}
