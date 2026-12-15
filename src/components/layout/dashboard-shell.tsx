"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { signOut } from "@/lib/auth-client";
import { cn } from "@/lib/cn";
import { Badge } from "@/components/ui/badge";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { CloseIcon, LogoutIcon, MenuIcon, TrainIcon } from "@/components/ui/icons";
import { toast } from "@/components/ui/toast";

export interface DashboardShellUser {
  name: string;
  email: string;
  badgeLabel?: string;
}

export interface DashboardShellProps {
  user: DashboardShellUser;
  brandHref: string;
  brandSublabel: string;
  navAriaLabel: string;
  nav: ReactNode;
  children: ReactNode;
}

function initials(name: string): string {
  const letters = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
  return letters || "U";
}

export function DashboardShell({
  user,
  brandHref,
  brandSublabel,
  navAriaLabel,
  nav,
  children,
}: DashboardShellProps) {
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  async function handleSignOut() {
    setSigningOut(true);
    try {
      const result = await signOut();
      if (result?.error) {
        const message =
          typeof result.error.message === "string" && result.error.message
            ? result.error.message
            : "Could not sign out. Please try again.";
        toast.error(message);
        return;
      }
      toast.success("Signed out successfully.");
      router.push("/login");
      router.refresh();
    } catch {
      toast.error("Could not sign out. Check your connection and try again.");
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-white/10 bg-slate-950/95 px-4 backdrop-blur lg:hidden">
        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          aria-label="Open navigation"
          className="rounded-lg p-2 text-slate-300 hover:bg-white/5 hover:text-white"
        >
          <MenuIcon className="h-5 w-5" />
        </button>
        <div className="flex items-center gap-2 text-sm font-semibold text-white">
          <Link
            href="/"
            aria-label="Go to homepage"
            className="rounded-md p-0.5 text-blue-400 transition-colors hover:text-blue-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-400"
          >
            <TrainIcon className="h-5 w-5" />
          </Link>
          <Link
            href={brandHref}
            className="rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-400"
          >
            RailWay BD
          </Link>
        </div>
      </header>

      {mobileOpen ? (
        <div
          className="fixed inset-0 z-40 bg-slate-950/70 lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      ) : null}

      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-72 flex-col border-r border-white/10 bg-slate-900 transition-transform duration-200 lg:translate-x-0",
          mobileOpen ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <div className="flex h-16 items-center justify-between border-b border-white/10 px-5">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              aria-label="Go to homepage"
              className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-500/15 text-blue-400 ring-1 ring-inset ring-blue-500/25 transition-colors hover:bg-blue-500/25 hover:text-blue-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-400"
            >
              <TrainIcon className="h-5 w-5" />
            </Link>
            <Link
              href={brandHref}
              className="rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-400"
            >
              <span className="block text-sm font-semibold text-white">
                RailWay BD
              </span>
              <span className="block text-[11px] uppercase tracking-wider text-slate-500">
                {brandSublabel}
              </span>
            </Link>
          </div>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/5 hover:text-white lg:hidden"
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        </div>

        <nav
          className="flex-1 space-y-1 overflow-y-auto px-3 py-4"
          aria-label={navAriaLabel}
          onClick={(event) => {
            const target = event.target as HTMLElement;
            if (target.closest("a")) setMobileOpen(false);
          }}
        >
          {nav}
        </nav>

        <div className="border-t border-white/10 p-4">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-800 text-xs font-semibold text-slate-200 ring-1 ring-inset ring-white/10">
              {initials(user.name)}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-white">
                {user.name}
              </p>
              <p className="truncate text-xs text-slate-500">{user.email}</p>
            </div>
          </div>
          <div className="mt-3 flex items-center justify-between gap-2">
            {user.badgeLabel ? (
              <Badge tone="blue">{user.badgeLabel}</Badge>
            ) : (
              <span />
            )}
            <div className="flex items-center gap-1">
              <ThemeToggle />
              <button
                type="button"
                onClick={handleSignOut}
                disabled={signingOut}
                className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium text-slate-400 transition-colors hover:bg-white/5 hover:text-white disabled:opacity-60"
              >
                <LogoutIcon className="h-4 w-4" />
                {signingOut ? "Signing out…" : "Sign out"}
              </button>
            </div>
          </div>
        </div>
      </aside>

      <div className="lg:pl-72">
        <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
