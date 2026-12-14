"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { cn } from "@/lib/cn";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import {
  AnalyticsIcon,
  DashboardIcon,
  HistoryIcon,
  TicketIcon,
  UserIcon,
} from "@/components/ui/icons";

export interface PassengerShellUser {
  name: string;
  email: string;
}

interface PassengerNavItem {
  label: string;
  href: string;
  icon: typeof DashboardIcon;
  active: (pathname: string, section: string | null) => boolean;
}

const NAV_ITEMS: PassengerNavItem[] = [
  {
    label: "Dashboard",
    href: "/dashboard",
    icon: DashboardIcon,
    active: (pathname, section) =>
      pathname === "/dashboard" && !section,
  },
  {
    label: "My Bookings",
    href: "/dashboard?section=bookings",
    icon: TicketIcon,
    active: (pathname, section) =>
      (pathname === "/dashboard" && section === "bookings") ||
      pathname.startsWith("/dashboard/bookings"),
  },
  {
    label: "Booking History",
    href: "/dashboard?section=history",
    icon: HistoryIcon,
    active: (pathname, section) =>
      pathname === "/dashboard" && section === "history",
  },
  {
    label: "Analytics",
    href: "/dashboard/analytics",
    icon: AnalyticsIcon,
    active: (pathname) => pathname.startsWith("/dashboard/analytics"),
  },
  {
    label: "Profile",
    href: "/dashboard?section=profile",
    icon: UserIcon,
    active: (pathname, section) =>
      pathname === "/dashboard" && section === "profile",
  },
];

export function PassengerShell({
  user,
  children,
}: {
  user: PassengerShellUser;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const section = searchParams.get("section");

  return (
    <DashboardShell
      user={{ name: user.name, email: user.email, badgeLabel: "Passenger" }}
      brandHref="/dashboard"
      brandSublabel="Passenger"
      navAriaLabel="Passenger dashboard"
      nav={
        <>
          {NAV_ITEMS.map((item) => {
            const active = item.active(pathname, section);
            const Icon = item.icon;
            return (
              <Link
                key={item.label}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                  active
                    ? "bg-blue-500/10 text-blue-300 ring-1 ring-inset ring-blue-500/20"
                    : "text-slate-400 hover:bg-white/5 hover:text-slate-100",
                )}
              >
                <Icon className="h-5 w-5 shrink-0" />
                {item.label}
              </Link>
            );
          })}
        </>
      }
    >
      {children}
    </DashboardShell>
  );
}
