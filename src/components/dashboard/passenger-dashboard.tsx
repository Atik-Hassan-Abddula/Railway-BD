"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ApiClientError, apiClient } from "@/lib/api-client";
import type { ApiMeta } from "@/types/api.types";
import type { BookingRecord, PassengerProfile } from "@/types/booking.types";
import { formatScheduleDateTime } from "@/components/schedules/schedule-utils";
import { toJourneyDateKey } from "@/utils/date-time";
import { Alert } from "@/components/ui/alert";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const PAGE_SIZE = 10;
const FINAL_STATUSES = new Set(["CANCELLED", "EXPIRED", "COMPLETED", "REFUNDED"]);

type Tab = "bookings" | "history" | "profile";

function statusTone(status: string): BadgeTone {
  if (status === "CONFIRMED") return "green";
  if (status === "PENDING" || status === "PAYMENT_REVIEW") return "amber";
  if (status === "CANCELLED" || status === "EXPIRED") return "red";
  return "slate";
}

export interface PassengerDashboardProps {
  user: { name: string; email: string };
}

function sectionToTab(section: string | null): Tab {
  if (section === "history") return "history";
  if (section === "profile") return "profile";
  return "bookings";
}

export function PassengerDashboard({ user }: PassengerDashboardProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const section = searchParams.get("section");
  const tab = sectionToTab(section);

  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [meta, setMeta] = useState<ApiMeta>();
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  const [profile, setProfile] = useState<PassengerProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileSaved, setProfileSaved] = useState(false);

  useEffect(() => {
    let ignore = false;

    apiClient
      .get<BookingRecord[]>(`/api/v1/bookings?page=${page}&limit=${PAGE_SIZE}`)
      .then((result) => {
        if (ignore) return;
        setBookings((current) =>
          page === 1 ? result.data : [...current, ...result.data],
        );
        setMeta(result.meta);
        setError(null);
      })
      .catch((caught: unknown) => {
        if (ignore) return;
        if (caught instanceof ApiClientError && caught.status === 401) {
          router.push(`/login?next=${encodeURIComponent("/dashboard")}`);
          return;
        }
        setError(caught instanceof Error ? caught.message : "Could not load bookings.");
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });

    return () => {
      ignore = true;
    };
  }, [page, reloadToken, router]);

  useEffect(() => {
    if (tab !== "profile" || profile) return;
    let ignore = false;

    apiClient
      .get<PassengerProfile>("/api/v1/users")
      .then((result) => {
        if (ignore) return;
        setProfile(result.data);
        setPhone(result.data.phone ?? "");
        setAddress(result.data.address ?? "");
        setProfileError(null);
      })
      .catch((caught: unknown) => {
        if (ignore) return;
        if (caught instanceof ApiClientError && caught.status === 401) {
          router.push(`/login?next=${encodeURIComponent("/dashboard")}`);
          return;
        }
        setProfileError(caught instanceof Error ? caught.message : "Could not load profile.");
      })
      .finally(() => {
        if (!ignore) setProfileLoading(false);
      });

    return () => {
      ignore = true;
    };
  }, [tab, profile, router]);

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSavingProfile(true);
    setProfileSaved(false);
    setProfileError(null);
    try {
      const result = await apiClient.patch<PassengerProfile>("/api/v1/users", {
        ...(phone.trim() ? { phone: phone.trim() } : {}),
        ...(address.trim() ? { address: address.trim() } : {}),
      });
      setProfile(result.data);
      setProfileSaved(true);
    } catch (caught) {
      setProfileError(caught instanceof Error ? caught.message : "Could not save profile.");
    } finally {
      setSavingProfile(false);
    }
  }

  const visible =
    tab === "history"
      ? bookings.filter((booking) => FINAL_STATUSES.has(booking.status))
      : bookings.filter((booking) => !FINAL_STATUSES.has(booking.status));

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-white">Passenger dashboard</h1>
          <p className="mt-1 text-sm text-slate-400">
            Welcome back, {user.name}. Manage your journeys and profile here.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/trains"
            className="inline-flex h-9 items-center rounded-lg bg-blue-600 px-4 text-sm font-semibold text-white hover:bg-blue-500"
          >
            Book a ticket
          </Link>
          <Link
            href="/dashboard/analytics"
            className="inline-flex h-9 items-center rounded-lg border border-white/10 px-4 text-sm font-medium text-slate-200 hover:bg-white/5"
          >
            My analytics
          </Link>
          <Link
            href="/#search"
            className="inline-flex h-9 items-center rounded-lg border border-white/10 px-4 text-sm font-medium text-slate-200 hover:bg-white/5"
          >
            Search trains
          </Link>
        </div>
      </div>

      <div
        role="tablist"
        aria-label="Dashboard sections"
        className="flex flex-wrap gap-1 rounded-xl border border-white/10 bg-slate-900/60 p-1"
      >
        {(
          [
            ["bookings", "My bookings"],
            ["history", "Booking history"],
            ["profile", "Profile"],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={tab === value}
            onClick={() => {
              if (value === "profile" && !profile) setProfileLoading(true);
              router.replace(`/dashboard?section=${value}`, { scroll: false });
            }}
            className={
              tab === value
                ? "rounded-lg bg-blue-500/15 px-3 py-2 text-sm font-medium text-blue-200 ring-1 ring-inset ring-blue-500/25"
                : "rounded-lg px-3 py-2 text-sm font-medium text-slate-400 hover:bg-white/5 hover:text-white"
            }
          >
            {label}
          </button>
        ))}
        <Link
          href="/dashboard/analytics"
          className="rounded-lg px-3 py-2 text-sm font-medium text-slate-400 hover:bg-white/5 hover:text-white"
        >
          Analytics
        </Link>
      </div>

      {tab === "profile" ? (
        <section className="max-w-xl rounded-2xl border border-white/10 bg-slate-900/50 p-5">
          <h2 className="text-base font-semibold text-white">Passenger profile</h2>
          <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs text-slate-500">Name</dt>
              <dd className="text-slate-200">{user.name}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Email</dt>
              <dd className="text-slate-200">{user.email}</dd>
            </div>
          </dl>

          {profileLoading ? (
            <p className="mt-4 text-sm text-slate-400">Loading profile…</p>
          ) : null}
          {profileError ? (
            <Alert variant="error" className="mt-4">
              {profileError}
            </Alert>
          ) : null}
          {profileSaved ? (
            <Alert variant="success" className="mt-4">
              Profile updated.
            </Alert>
          ) : null}

          <form onSubmit={saveProfile} className="mt-4 space-y-3" noValidate>
            <Input
              label="Phone"
              name="phone"
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              placeholder="01XXXXXXXXX"
            />
            <Input
              label="Address"
              name="address"
              value={address}
              onChange={(event) => setAddress(event.target.value)}
              placeholder="Optional mailing address"
              maxLength={300}
            />
            <Button type="submit" loading={savingProfile}>
              Save profile
            </Button>
          </form>
        </section>
      ) : (
        <section className="space-y-3">
          {loading && page === 1 ? (
            <p className="rounded-xl border border-white/10 bg-slate-900/50 p-8 text-center text-sm text-slate-400">
              Loading bookings…
            </p>
          ) : null}

          {error ? (
            <div className="space-y-3 rounded-xl border border-white/10 bg-slate-900/60 p-4">
              <Alert variant="error">{error}</Alert>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setLoading(true);
                  setPage(1);
                  setReloadToken((token) => token + 1);
                }}
              >
                Try again
              </Button>
            </div>
          ) : null}

          {!loading && !error && visible.length === 0 ? (
            <div className="rounded-xl border border-dashed border-white/10 bg-slate-900/40 p-8 text-center">
              <h2 className="text-sm font-semibold text-white">
                {tab === "history" ? "No past bookings yet" : "No active bookings"}
              </h2>
              <p className="mt-1 text-sm text-slate-400">
                {tab === "history"
                  ? "Completed, cancelled and expired journeys will appear here."
                  : "Book a journey and it will appear here."}
              </p>
              <Link
                href="/trains"
                className="mt-3 inline-block text-sm font-medium text-blue-400 hover:text-blue-300"
              >
                Browse trains →
              </Link>
            </div>
          ) : null}

          {visible.map((booking) => (
            <article
              key={booking._id}
              className="rounded-xl border border-white/10 bg-slate-900/60 p-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-mono text-sm font-semibold text-white">
                    {booking.reference}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-400">
                    Journey {toJourneyDateKey(booking.journeyDate) || "—"} · booked{" "}
                    {booking.createdAt ? formatScheduleDateTime(booking.createdAt) : "—"}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Badge tone={statusTone(booking.status)}>{booking.status}</Badge>
                  <Badge tone={booking.paymentStatus === "PAID" ? "green" : "slate"}>
                    Payment {booking.paymentStatus}
                  </Badge>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3 text-sm">
                <span className="text-slate-300">
                  BDT {booking.totalAmount}
                  {booking.expiresAt ? (
                    <span className="ml-3 text-xs text-slate-500">
                      Hold until {formatScheduleDateTime(String(booking.expiresAt))}
                    </span>
                  ) : null}
                </span>
                <Link
                  href={`/dashboard/bookings/${booking._id}`}
                  className="text-sm font-medium text-blue-400 hover:text-blue-300"
                >
                  View details →
                </Link>
              </div>
            </article>
          ))}

          {meta && meta.page < meta.totalPages ? (
            <div className="text-center">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setLoading(true);
                  setPage(meta.page + 1);
                }}
              >
                Load more
              </Button>
            </div>
          ) : null}
        </section>
      )}
    </div>
  );
}
