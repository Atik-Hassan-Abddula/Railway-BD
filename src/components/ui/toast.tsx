"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/cn";

type ToastTone = "success" | "error" | "loading";

export interface ToastItem {
  id: string;
  tone: ToastTone;
  message: string;
}

type Listener = (items: ToastItem[]) => void;

let items: ToastItem[] = [];
const listeners = new Set<Listener>();
let counter = 0;

function emit() {
  for (const listener of listeners) listener(items);
}

function remove(id: string) {
  items = items.filter((item) => item.id !== id);
  emit();
}

function push(tone: ToastTone, message: string, duration = tone === "loading" ? 0 : 3600) {
  const id = `toast-${++counter}-${Date.now()}`;
  items = [...items.filter((item) => !(tone !== "loading" && item.tone === "loading")), { id, tone, message }];
  emit();
  if (duration > 0) {
    window.setTimeout(() => remove(id), duration);
  }
  return id;
}

export const toast = {
  success(message: string) {
    return push("success", message);
  },
  error(message: string) {
    return push("error", message, 4400);
  },
  loading(message: string) {
    return push("loading", message, 0);
  },
  dismiss(id?: string) {
    if (id) remove(id);
    else {
      items = [];
      emit();
    }
  },
};

function Icon({ tone }: { tone: ToastTone }) {
  if (tone === "loading") {
    return (
      <svg className="h-4 w-4 animate-spin text-cyan-300" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeOpacity="0.25" strokeWidth="2" />
        <path d="M12 3.5a8.5 8.5 0 0 1 8.5 8.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </svg>
    );
  }
  if (tone === "success") {
    return (
      <svg className="h-4 w-4 text-emerald-300" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.8" />
        <path d="m8 12 2.5 2.5L16 9" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  return (
    <svg className="h-4 w-4 text-red-300" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.8" />
      <path d="M9 9l6 6m0-6-6 6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

export function Toaster() {
  const [current, setCurrent] = useState<ToastItem[]>([]);

  useEffect(() => {
    const listener: Listener = (next) => setCurrent(next);
    listeners.add(listener);
    listener(items);
    return () => {
      listeners.delete(listener);
    };
  }, []);

  return (
    <div
      aria-label="Notifications"
      className="pointer-events-none fixed right-4 top-4 z-[110] flex w-[min(24rem,calc(100vw-2rem))] flex-col gap-2"
    >
      {current.map((item) => (
        <div
          key={item.id}
          role={item.tone === "error" ? "alert" : "status"}
          aria-live={item.tone === "error" ? "assertive" : "polite"}
          className={cn(
            "pointer-events-auto flex items-start gap-3 rounded-xl border px-4 py-3 text-sm shadow-2xl shadow-black/40 backdrop-blur",
            item.tone === "success" && "border-emerald-500/25 bg-slate-900/95 text-slate-100",
            item.tone === "error" && "border-red-500/25 bg-slate-900/95 text-slate-100",
            item.tone === "loading" && "border-cyan-500/25 bg-slate-900/95 text-slate-100",
          )}
        >
          <span className="mt-0.5 shrink-0">
            <Icon tone={item.tone} />
          </span>
          <p className="min-w-0 flex-1 leading-5">{item.message}</p>
          {item.tone !== "loading" ? (
            <button
              type="button"
              onClick={() => toast.dismiss(item.id)}
              className="shrink-0 rounded p-0.5 text-slate-500 transition-colors hover:text-slate-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-400"
              aria-label="Dismiss notification"
            >
              <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M7 7l10 10M17 7 7 17" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
              </svg>
            </button>
          ) : null}
        </div>
      ))}
    </div>
  );
}
