"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ROLE_LABELS, type Role } from "@/config/roles.config";
import { cn } from "@/lib/cn";
import type { AdminNavIcon, AdminNavItem } from "@/lib/admin-nav";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import {
  AnalyticsIcon,
  CalendarIcon,
  CoachIcon,
  DashboardIcon,
  InventoryIcon,
  RouteIcon,
  StationIcon,
  TrainIcon,
  UserIcon,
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
  if (icon === "users") return <UserIcon className={className} />;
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

export function AdminShell({ user, navItems, children }: AdminShellProps) {
  const pathname = usePathname();

  function isActive(href: string): boolean {
    return href === "/admin" ? pathname === href : pathname.startsWith(href);
  }

  return (
    <DashboardShell
      user={{
        name: user.name,
        email: user.email,
        badgeLabel: ROLE_LABELS[user.role],
      }}
      brandHref="/admin"
      brandSublabel="Administration"
      navAriaLabel="Administration"
      nav={
        <>
          {navItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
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
        </>
      }
    >
      {children}
    </DashboardShell>
  );
}
