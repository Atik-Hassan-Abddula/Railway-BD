"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ROLE_LABELS, type Role } from "@/config/roles.config";
import { signOut } from "@/lib/auth-client";
import { cn } from "@/lib/cn";
import type { AdminNavIcon, AdminNavItem } from "@/lib/admin-nav";
import { Badge } from "@/components/ui/badge";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import {
  AnalyticsIcon,
  CalendarIcon,
  CloseIcon,
  CoachIcon,
  DashboardIcon,
  InventoryIcon,
  LogoutIcon,
  MenuIcon,
  RouteIcon,
  StationIcon,
  TrainIcon,
} from "@/components/ui/icons";

export interface AdminShellUser {
  name: string;
  email: string;
  role: Role;
}

export interface AdminShellProps {
  user: AdminShellUser;
  navItems: AdminNavItem[];
  children: ReactNode;
}

function NavIcon({ icon }: { icon: AdminNavIcon }) {
  const className = "h-5 w-5 shrink-0";
  if (icon === "analytics") return <AnalyticsIcon className={className} />;
  if (icon === "coach") return <CoachIcon className={className} />;
  if (icon === "station") return <StationIcon className={className} />;
  if (icon === "route") return <RouteIcon className={className} />;
  if (icon === "schedule") return <CalendarIcon className={className} />;
  if (icon === "inventory") return <InventoryIcon className={className} />;
  return icon === "train" ? (
    <TrainIcon className={className} />
  ) : (
    <DashboardIcon className={className} />
  );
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

export function AdminShell({ user, navItems, children }: AdminShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await signOut();
      router.push("/login");
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  }

  function isActive(href: string): boolean {
    return href === "/admin" ? pathname === href : pathname.startsWith(href);
  }

  const sidebar = (
    <aside
      className={cn(
        "fixed inset-y-0 left-0 z-50 flex w-72 flex-col border-r border-white/10 bg-slate-900 transition-transform duration-200 lg:translate-x-0",
        mobileOpen ? "translate-x-0" : "-translate-x-full",
      )}
    >
      <div className="flex h-16 items-center justify-between border-b border-white/10 px-5">
        <Link href="/admin" className="flex items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-500/15 text-blue-400 ring-1 ring-inset ring-blue-500/25">
            <TrainIcon className="h-5 w-5" />
          </span>
          <span>
            <span className="block text-sm font-semibold text-white">RailWay BD</span>
            <span className="block text-[11px] uppercase tracking-wider text-slate-500">
              Administration
            </span>
          </span>
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          aria-label="Close navigation"
          className="rounded-lg p-1.5 text-slate-400 hover:bg-white/5 hover:text-white lg:hidden"
        >
          <CloseIcon className="h-4 w-4" />
        </button>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4" aria-label="Administration">
        {navItems.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            onClick={() => setMobileOpen(false)}
            aria-current={isActive(item.href) ? "page" : undefined}
            className={cn(
              "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
              isActive(item.href)
                ? "bg-blue-500/10 text-blue-300 ring-1 ring-inset ring-blue-500/20"
                : "text-slate-400 hover:bg-white/5 hover:text-slate-100",
            )}
          >
            <NavIcon icon={item.icon} />
            {item.label}
          </Link>
        ))}
      </nav>

      <div className="border-t border-white/10 p-4">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-800 text-xs font-semibold text-slate-200 ring-1 ring-inset ring-white/10">
            {initials(user.name)}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-white">{user.name}</p>
            <p className="truncate text-xs text-slate-500">{user.email}</p>
          </div>
        </div>
        <div className="mt-3 flex items-center justify-between gap-2">
          <Badge tone="blue">{ROLE_LABELS[user.role]}</Badge>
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
  );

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
        <Link href="/admin" className="flex items-center gap-2 text-sm font-semibold text-white">
          <TrainIcon className="h-5 w-5 text-blue-400" />
          RailWay BD
        </Link>
      </header>

      {mobileOpen ? (
        <div
          className="fixed inset-0 z-40 bg-slate-950/70 lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      ) : null}

      {sidebar}

      <div className="lg:pl-72">
        <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
