import { Suspense } from "react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { PublicShell } from "@/components/layout/public-shell";
import { TrainSearch } from "@/components/home/train-search";
import { PopularRoutes } from "@/components/home/popular-routes";
import { TrainScheduleBoard } from "@/components/trains/train-schedule-board";
import { Badge } from "@/components/ui/badge";
import {
  CalendarIcon,
  LockIcon,
  RouteIcon,
  TicketIcon,
  TrainIcon,
} from "@/components/ui/icons";
import { cn } from "@/lib/cn";

// The train board reads the current date on the client, so the homepage is
// rendered per request instead of being frozen at build time.
export const instant = false;

export const metadata: Metadata = {
  title: { absolute: "RailWay BD - Premium railway booking across Bangladesh" },
  description:
    "Search real train departures across Bangladesh, compare fares and whole-journey seat availability, and book your railway journey with RailWay BD.",
};

const PRIMARY_CTA =
  "inline-flex h-11 items-center justify-center rounded-xl bg-blue-600 px-5 text-sm font-semibold text-white shadow-lg shadow-blue-950/40 transition-colors hover:bg-blue-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-400";
const SECONDARY_CTA =
  "inline-flex h-11 items-center justify-center rounded-xl border border-white/15 bg-white/5 px-5 text-sm font-semibold text-slate-100 backdrop-blur transition-colors hover:border-amber-300/40 hover:bg-amber-400/10 hover:text-amber-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300";

const BENEFITS = [
  {
    title: "Real railway data",
    description:
      "Stations, departures, fares and availability come from the live railway database - never a hardcoded list.",
    icon: TrainIcon,
  },
  {
    title: "Whole-journey availability",
    description:
      "See inventory-aware seat summaries for the full journey before choosing your departure.",
    icon: TicketIcon,
  },
  {
    title: "Secure booking flow",
    description:
      "Server-validated seat holds and SSLCommerz payment handling keep your booking details protected.",
    icon: LockIcon,
  },
  {
    title: "Dhaka-accurate timing",
    description:
      "Journey dates, departures and stop times follow Asia/Dhaka railway time.",
    icon: CalendarIcon,
  },
  {
    title: "Routes that make sense",
    description:
      "Filter by From and To station to see only the trains that actually serve your pair.",
    icon: RouteIcon,
  },
  {
    title: "A bilingual assistant",
    description:
      "Ask questions in Bangla, English or Banglish for help with travel, coding, study or writing.",
    icon: TrainIcon,
  },
];

const GALLERY = [
  {
    src: "/images/home/bangladesh-railway-3.jpg",
    alt: "Bangladesh Railway train on the network",
    title: "The network",
    description: "Across districts, divisions and daily commutes.",
  },
  {
    src: "/images/home/scene-from-bangladesh-railway-train-7.jpg",
    alt: "View from a Bangladesh Railway train",
    title: "The view",
    description: "Window seats, green fields and the journey between.",
  },
  {
    src: "/images/home/bangladesh-railway-train-at-parbotipur-station.jpg",
    alt: "A Bangladesh Railway train at Parbotipur station",
    title: "The platform",
    description: "Every departure begins at a station.",
  },
];

export default function HomePage() {
  return (
    <PublicShell>
      <main>
        {/* Hero + booking search */}
        <section className="hero-dark relative isolate overflow-hidden border-b border-white/5 bg-slate-950">
          <Image
            src="/images/home/bangladesh-railway-train-05.jpg"
            alt="Bangladesh Railway passenger train"
            fill
            priority
            sizes="100vw"
            className="-z-20 object-cover object-center"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 -z-10 bg-gradient-to-r from-slate-950 via-slate-950/92 to-slate-950/40"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 -z-10 bg-gradient-to-t from-slate-950 via-slate-950/25 to-slate-950/10"
          />
          <div
            aria-hidden="true"
            className="animate-hero-glow absolute -left-24 top-10 -z-10 h-[30rem] w-[30rem] rounded-full bg-[radial-gradient(circle,rgba(37,99,235,0.32),transparent_65%)]"
          />
          <div
            aria-hidden="true"
            className="absolute -right-24 bottom-0 -z-10 h-[28rem] w-[28rem] rounded-full bg-[radial-gradient(circle,rgba(251,146,60,0.18),transparent_65%)]"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 -z-10 opacity-[0.05]"
            style={{
              backgroundImage:
                "linear-gradient(to right, white 1px, transparent 1px), linear-gradient(to bottom, white 1px, transparent 1px)",
              backgroundSize: "64px 64px",
            }}
          />

          <div className="mx-auto grid w-full max-w-7xl gap-12 px-4 py-16 sm:px-6 sm:py-20 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:items-center lg:gap-14 lg:px-8 lg:py-24">
            <div className="animate-hero-rise max-w-2xl">
              <Badge tone="amber">Premium railway travel</Badge>
              <h1 className="mt-5 text-4xl font-semibold tracking-[-0.04em] text-white sm:text-5xl lg:text-[3.7rem] lg:leading-[1.03]">
                Bangladesh by rail,{" "}
                <span className="text-blue-300">beautifully booked.</span>
              </h1>
              <p className="mt-5 max-w-xl text-base leading-7 text-slate-300 sm:text-lg">
                Search real departures, compare fares and whole-journey seat
                availability, and hold the exact seats you choose - all in one
                premium railway experience.
              </p>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <Link href="#search" className={PRIMARY_CTA}>
                  Search trains
                </Link>
                <Link href="/trains" className={SECONDARY_CTA}>
                  Browse the board
                </Link>
              </div>

              <dl className="mt-10 grid max-w-xl grid-cols-3 gap-4 border-t border-white/10 pt-6">
                {[
                  ["Schedules", "Real data"],
                  ["Railway time", "Asia/Dhaka"],
                  ["Per booking", "1-6 seats"],
                ].map(([label, value]) => (
                  <div key={label}>
                    <dt className="text-[11px] uppercase tracking-wider text-slate-500">
                      {label}
                    </dt>
                    <dd className="mt-1 text-sm font-semibold text-slate-200">
                      {value}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>

            <div
              id="search"
              className="animate-hero-rise group relative scroll-mt-24 overflow-hidden rounded-3xl border border-white/15 bg-slate-950/75 p-5 shadow-2xl shadow-blue-950/50 ring-1 ring-inset ring-white/5 backdrop-blur-xl transition-colors hover:border-blue-400/30 sm:p-6"
              style={{ animationDelay: "120ms" }}
            >
              <div
                aria-hidden="true"
                className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-blue-400/70 to-transparent"
              />
              <div className="mb-5 flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-500/15 text-blue-300 ring-1 ring-inset ring-blue-500/25">
                    <TrainIcon className="h-5 w-5" />
                  </span>
                  <div>
                    <h2 className="text-base font-semibold text-white">
                      Find your train
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-400">
                      Choose stations and a date to see real departures.
                    </p>
                  </div>
                </div>
                <span className="shrink-0 rounded-full bg-emerald-500/10 px-2.5 py-1 text-[10px] font-medium uppercase tracking-wider text-emerald-300 ring-1 ring-inset ring-emerald-500/20">
                  Live data
                </span>
              </div>

              <TrainSearch />

              <p className="mt-4 flex items-center gap-2 border-t border-white/10 pt-3 text-[11px] text-slate-500">
                <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
                Station list, departures and availability come from the railway
                database.
              </p>
            </div>
          </div>
        </section>

        {/* Popular routes - grouped from real public departures */}
        <section className="relative border-b border-white/5 bg-slate-950 py-16 sm:py-20">
          <div
            aria-hidden="true"
            className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-amber-300/30 to-transparent"
          />
          <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div className="max-w-2xl">
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-amber-300">
                  Explore the network
                </p>
                <h2 className="mt-2 text-2xl font-semibold tracking-tight text-white sm:text-3xl">
                  Popular routes
                </h2>
                <p className="mt-2 text-sm leading-6 text-slate-400 sm:text-base">
                  Route cards are grouped from real public departures - never a
                  hardcoded list. Open one to search that station pair.
                </p>
              </div>
              <Link
                href="/trains"
                className="inline-flex h-10 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/5 px-4 text-sm font-medium text-slate-200 transition-colors hover:border-amber-300/30 hover:bg-amber-400/10 hover:text-amber-100"
              >
                View all trains →
              </Link>
            </div>

            <div className="mt-10">
              <PopularRoutes />
            </div>
          </div>
        </section>

        {/* Upcoming trains - real public schedules */}
        <section className="home-all-trains relative border-b border-white/5 bg-gradient-to-b from-slate-900/60 via-slate-950 to-slate-950 py-14 sm:py-16">
          <div
            aria-hidden="true"
            className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-blue-400/30 to-transparent"
          />
          <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div className="max-w-2xl">
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-blue-300">
                  Live from RailWay BD
                </p>
                <h2 className="mt-2 text-2xl font-semibold tracking-tight text-white sm:text-3xl">
                  Upcoming trains
                </h2>
                <p className="mt-2 text-sm leading-6 text-slate-400 sm:text-base">
                  Real schedules, fares and whole-journey availability from the
                  railway database. No invented departures.
                </p>
              </div>
              <Link
                href="/trains"
                className="inline-flex h-10 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/5 px-4 text-sm font-medium text-slate-200 transition-colors hover:border-blue-400/30 hover:bg-blue-500/10 hover:text-blue-200"
              >
                Full schedule board →
              </Link>
            </div>

            <Suspense
              fallback={
                <p className="rounded-xl border border-white/10 bg-slate-900/50 p-8 text-center text-sm text-slate-400">
                  Loading train schedules…
                </p>
              }
            >
              <TrainScheduleBoard compact />
            </Suspense>
          </div>
        </section>

        {/* Why choose */}
        <section className="border-b border-white/5 bg-slate-900/40 py-16 sm:py-20">
          <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-amber-300">
                Built for the journey
              </p>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight text-white sm:text-3xl">
                Why choose RailWay BD
              </h2>
              <p className="mt-2 text-sm leading-6 text-slate-400 sm:text-base">
                Real railway data, careful booking safeguards and the details that
                matter on travel day.
              </p>
            </div>

            <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {BENEFITS.map(({ title, description, icon: Icon }, index) => (
                <article
                  key={title}
                  className="group relative overflow-hidden rounded-2xl border border-white/10 bg-slate-950/60 p-5 transition duration-300 hover:-translate-y-0.5 hover:border-blue-400/25 hover:bg-slate-900/80"
                >
                  <span
                    aria-hidden="true"
                    className="absolute right-4 top-4 text-[11px] font-mono text-slate-700"
                  >
                    0{index + 1}
                  </span>
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/10 text-blue-300 ring-1 ring-inset ring-blue-500/20 transition-colors group-hover:bg-amber-400/10 group-hover:text-amber-300 group-hover:ring-amber-400/20">
                    <Icon className="h-5 w-5" />
                  </span>
                  <h3 className="mt-4 text-sm font-semibold text-white">{title}</h3>
                  <p className="mt-1.5 text-sm leading-6 text-slate-400">
                    {description}
                  </p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Travel gallery */}
        <section className="border-b border-white/5 bg-slate-950 py-16 sm:py-20">
          <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-blue-300">
                On the rails
              </p>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight text-white sm:text-3xl">
                Travel gallery
              </h2>
              <p className="mt-2 text-sm leading-6 text-slate-400 sm:text-base">
                A glimpse of rail travel across Bangladesh, photographed on the
                network.
              </p>
            </div>

            <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {GALLERY.map((experience, index) => (
                <figure
                  key={experience.src}
                  className={cn(
                    "hero-dark group relative overflow-hidden rounded-2xl border border-white/10 bg-slate-900/40",
                    index === 0 && "sm:col-span-2 lg:col-span-1",
                  )}
                >
                  <div className="relative aspect-[4/3]">
                    <Image
                      src={experience.src}
                      alt={experience.alt}
                      fill
                      sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                      className="object-cover transition-transform duration-700 group-hover:scale-105"
                    />
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 bg-gradient-to-t from-slate-950/95 via-slate-950/20 to-transparent"
                    />
                    <figcaption className="absolute inset-x-0 bottom-0 p-4">
                      <p className="text-sm font-semibold text-white">
                        {experience.title}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-300">
                        {experience.description}
                      </p>
                    </figcaption>
                  </div>
                </figure>
              ))}
            </div>

            <p className="mt-6 text-xs text-slate-500">
              Photography from Wikimedia Commons, licensed CC BY-SA 4.0.
              Attribution details are included with the image assets.
            </p>
          </div>
        </section>
      </main>
    </PublicShell>
  );
}
