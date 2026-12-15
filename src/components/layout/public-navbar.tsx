"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ROLE_LABELS } from "@/config/roles.config";
import { signOut } from "@/lib/auth-client";
import { getDashboardPath, type SessionUser } from "@/lib/auth-navigation";
import { displayEmail, displayName } from "@/lib/user-display";
import { cn } from "@/lib/cn";
import { Badge } from "@/components/ui/badge";
import {
  CloseIcon,
  DashboardIcon,
  LogoutIcon,
  MenuIcon,
  TrainIcon,
} from "@/components/ui/icons";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { UserAvatar } from "@/components/layout/user-avatar";
import { toast } from "@/components/ui/toast";

export interface PublicNavbarProps {
  user: SessionUser | null;
  loading: boolean;
}

/**
 * Public navigation links. "Routes" is intentionally absent: there is no
 * public route page yet, so linking it would be a broken destination.
 */
const NAV_LINKS = [
  { href: "/", label: "Home" },
  { href: "/trains", label: "Trains" },
  { href: "/#search", label: "Search Trains" },
];

const MENU_ITEM_CLASS =
  "flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-300 transition-colors hover:bg-white/5 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-400";

export function PublicNavbar({ user, loading }: PublicNavbarProps) {
  const router = useRouter();
  const pathname = usePathname();
  const menuId = useId();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState<string | null>(null);

  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const menuPanelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;

    function handlePointerDown(event: PointerEvent) {
      const target = event.target as Node;
      if (menuPanelRef.current?.contains(target)) return;
      if (menuButtonRef.current?.contains(target)) return;
      setMenuOpen(false);
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setMenuOpen(false);
      menuButtonRef.current?.focus();
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [menuOpen]);

  async function handleSignOut() {
    setSigningOut(true);
    setSignOutError(null);

    try {
      const result = await signOut();
      if (result?.error) {
        const message =
          typeof result.error.message === "string" && result.error.message
            ? result.error.message
            : "Could not sign out. Please try again.";
        setSignOutError(message);
        toast.error(message);
        return;
      }

      setMenuOpen(false);
      toast.success("Signed out successfully.");
      router.push("/");
      router.refresh();
    } catch {
      const message = "Could not sign out. Check your connection and try again.";
      setSignOutError(message);
      toast.error(message);
    } finally {
      setSigningOut(false);
    }
  }

  function handleMenuKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;

    const items = Array.from(
      menuPanelRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [],
    );
    if (items.length === 0) return;

    event.preventDefault();
    const currentIndex = items.indexOf(document.activeElement as HTMLElement);
    const nextIndex =
      event.key === "ArrowDown"
        ? currentIndex < 0
          ? 0
          : (currentIndex + 1) % items.length
        : currentIndex <= 0
          ? items.length - 1
          : currentIndex - 1;

    items[nextIndex]?.focus();
  }

  function closeMobile() {
    setMobileOpen(false);
  }

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-slate-950/90 backdrop-blur">
      <div className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <Link href="/" onClick={closeMobile} className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-500/15 text-blue-400 ring-1 ring-inset ring-blue-500/25">
            <TrainIcon className="h-5 w-5" />
          </span>
          <span>
            <span className="block text-sm font-semibold text-white">RailWay BD</span>
            <span className="hidden text-[11px] uppercase tracking-wider text-slate-500 sm:block">
              Railway travel
            </span>
          </span>
        </Link>

        <nav className="hidden items-center gap-1 md:flex" aria-label="Main">
          {NAV_LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              aria-current={link.href === "/" && pathname === "/" ? "page" : undefined}
              className={cn(
                "rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                link.href === "/" && pathname === "/"
                  ? "bg-blue-500/10 text-blue-300"
                  : "text-slate-400 hover:bg-white/5 hover:text-white",
              )}
            >
              {link.label}
            </Link>
          ))}
          {user ? (
            <Link
              href={getDashboardPath(user.role)}
              aria-current={
                pathname.startsWith(getDashboardPath(user.role)) ? "page" : undefined
              }
              className={cn(
                "rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                pathname.startsWith(getDashboardPath(user.role))
                  ? "bg-blue-500/10 text-blue-300"
                  : "text-slate-400 hover:bg-white/5 hover:text-white",
              )}
            >
              Dashboard
            </Link>
          ) : null}
        </nav>

        <div className="flex items-center gap-2">
          <ThemeToggle />
          {loading ? (
            <span
              aria-hidden="true"
              className="h-9 w-9 animate-pulse rounded-full bg-slate-800"
            />
          ) : user ? (
            <div className="relative">
              <button
                ref={menuButtonRef}
                type="button"
                onClick={() => {
                  setMenuOpen((open) => !open);
                  setSignOutError(null);
                }}
                onKeyDown={(event) => {
                  if (event.key !== "ArrowDown") return;
                  event.preventDefault();
                  setMenuOpen(true);
                  requestAnimationFrame(() => {
                    menuPanelRef.current
                      ?.querySelector<HTMLElement>('[role="menuitem"]')
                      ?.focus();
                  });
                }}
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                aria-controls={menuOpen ? menuId : undefined}
                aria-label={menuOpen ? "Close user menu" : "Open user menu"}
                className="rounded-full transition-shadow hover:ring-2 hover:ring-blue-500/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-400"
              >
                <UserAvatar name={user.name} />
              </button>

              {menuOpen ? (
                <div
                  ref={menuPanelRef}
                  id={menuId}
                  role="menu"
                  aria-label="User menu"
                  onKeyDown={handleMenuKeyDown}
                  className="absolute right-0 top-full z-50 mt-2 w-72 max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-white/10 bg-slate-900 shadow-2xl shadow-black/50"
                >
                  <div className="flex items-center gap-3 border-b border-white/10 px-4 py-4">
                    <UserAvatar name={user.name} size="lg" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-white">
                        {displayName(user.name)}
                      </p>
                      <p className="truncate text-xs text-slate-400">
                        {displayEmail(user.email)}
                      </p>
                      <Badge tone="blue" className="mt-1.5">
                        {ROLE_LABELS[user.role]}
                      </Badge>
                    </div>
                  </div>

                  <div className="p-2">
                    <Link
                      href={getDashboardPath(user.role)}
                      role="menuitem"
                      onClick={() => setMenuOpen(false)}
                      className={MENU_ITEM_CLASS}
                    >
                      <DashboardIcon className="h-4 w-4" />
                      Dashboard
                    </Link>

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => void handleSignOut()}
                      disabled={signingOut}
                      className={cn(
                        MENU_ITEM_CLASS,
                        "text-red-300 hover:bg-red-500/10 hover:text-red-200 disabled:cursor-not-allowed disabled:opacity-60",
                      )}
                    >
                      <LogoutIcon className="h-4 w-4" />
                      {signingOut ? "Signing out…" : "Sign out"}
                    </button>
                  </div>

                  {signOutError ? (
                    <p role="alert" className="border-t border-white/10 px-4 py-3 text-xs text-red-300">
                      {signOutError}
                    </p>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : (
            <div className="hidden items-center gap-2 md:flex">
              <Link
                href="/login"
                className="rounded-lg px-3 py-2 text-sm font-medium text-slate-300 transition-colors hover:bg-white/5 hover:text-white"
              >
                Login
              </Link>
              <Link
                href="/register"
                className="inline-flex h-9 items-center rounded-lg bg-blue-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-blue-500"
              >
                Sign Up
              </Link>
            </div>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((open) => !open)}
            aria-expanded={mobileOpen}
            aria-controls="public-mobile-nav"
            aria-label={mobileOpen ? "Close navigation" : "Open navigation"}
            className="rounded-lg p-2 text-slate-300 hover:bg-white/5 hover:text-white md:hidden"
          >
            {mobileOpen ? <CloseIcon className="h-5 w-5" /> : <MenuIcon className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileOpen ? (
        <div id="public-mobile-nav" className="border-t border-white/10 bg-slate-950 px-4 py-4 md:hidden">
          <nav className="flex flex-col gap-1" aria-label="Mobile">
            {NAV_LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                onClick={closeMobile}
                className="rounded-lg px-3 py-2 text-sm font-medium text-slate-300 hover:bg-white/5 hover:text-white"
              >
                {link.label}
              </Link>
            ))}
          </nav>

          {!loading && user ? (
            <Link
              href={getDashboardPath(user.role)}
              onClick={closeMobile}
              className="mt-3 flex items-center gap-2 rounded-lg bg-slate-900 px-3 py-2 text-sm font-medium text-slate-200 ring-1 ring-inset ring-white/10 hover:bg-slate-800"
            >
              <DashboardIcon className="h-4 w-4" />
              Dashboard
            </Link>
          ) : null}

          {!loading && !user ? (
            <div className="mt-3 flex gap-2">
              <Link
                href="/login"
                onClick={closeMobile}
                className="inline-flex h-9 flex-1 items-center justify-center rounded-lg bg-slate-800 text-sm font-medium text-slate-100 ring-1 ring-inset ring-white/10 hover:bg-slate-700"
              >
                Login
              </Link>
              <Link
                href="/register"
                onClick={closeMobile}
                className="inline-flex h-9 flex-1 items-center justify-center rounded-lg bg-blue-600 text-sm font-semibold text-white hover:bg-blue-500"
              >
                Sign Up
              </Link>
            </div>
          ) : null}
        </div>
      ) : null}
    </header>
  );
}
