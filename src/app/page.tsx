import { Suspense } from "react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { PublicShell } from "@/components/layout/public-shell";
import { TrainSearch } from "@/components/home/train-search";
import { TrainScheduleBoard } from "@/components/trains/train-schedule-board";
import { Badge } from "@/components/ui/badge";
import {
  LockIcon,
  RouteIcon,
  StationIcon,
  TicketIcon,
  TrainIcon,
} from "@/components/ui/icons";

// The all-trains board reads the current date on the client, so the homepage
// is rendered per request instead of being frozen at build time.
export const instant = false;

export const metadata: Metadata = {
  title: { absolute: "RailWay BD - Railway booking and travel planning" },
  description:
    "Search real train departures across Bangladesh, compare fares and seat availability, and plan your railway journey with RailWay BD.",
};

const PRIMARY_CTA =
  "inline-flex h-11 items-center justify-center rounded-lg bg-blue-600 px-5 text-sm font-semibold text-white transition-colors hover:bg-blue-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-400";
const SECONDARY_CTA =
  "inline-flex h-11 items-center justify-center rounded-lg bg-slate-800 px-5 text-sm font-semibold text-slate-100 ring-1 ring-inset ring-white/10 transition-colors hover:bg-slate-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-400";

const BENEFITS = [
  {
    title: "Real station data",
    description:
      "From and To options come from the live public station catalogue, not a hardcoded list.",
    icon: StationIcon,
  },
  {
    title: "Secure payments",
    description:
      "Payment handling runs through SSLCommerz with server-side transaction validation.",
    icon: LockIcon,
  },
  {
    title: "Booking management",
    description:
      "Bookings, seat holds and cancellations are handled by the booking API with expiry-aware holds.",
    icon: TicketIcon,
  },
  {
    title: "Dhaka-accurate timing",
    description:
      "Journey dates, departures and stop times follow Asia/Dhaka railway time.",
    icon: RouteIcon,
  },
];

const EXPERIENCES = [
  {
    src: "/images/home/bangladesh-railway-3.jpg",
    alt: "Bangladesh Railway passenger train at a station",
    title: "On the platform",
    description: "Passenger services connecting communities across the network.",
  },
  {
    src: "/images/home/scene-from-bangladesh-railway-train-7.jpg",
    alt: "View from a Bangladesh Railway train",
    title: "On the move",
    description: "The view from the window is part of the journey.",
  },
  {
    src: "/images/home/bangladesh-railway-train-at-parbotipur-station.jpg",
    alt: "A Bangladesh Railway train at Parbotipur station",
    title: "Station stops",
    description: "Every departure starts and ends at a station.",
  },
];

const STEPS = [
  {
    title: "Search your journey",
    description: "Choose your From and To stations and a journey date.",
  },
  {
    title: "Compare trains",
    description:
      "Review departures, durations, fares and whole-journey seat availability.",
  },
  {
    title: "Complete your booking",
    description:
      "Pick your seats, enter passenger details and hold them with a pending booking.",
  },
];

export default function HomePage() {
  return (
    <PublicShell>
      <main>
        {/* Hero with the real search */}
        <section className="hero-dark relative isolate overflow-hidden border-b border-white/5">
          <Image
            src="/images/home/bangladesh-railway-train-05.jpg"
            alt=""
            fill
            priority
            sizes="100vw"
            className="-z-20 object-cover object-center"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 -z-10 bg-gradient-to-r from-slate-950 via-slate-950/90 to-slate-950/30"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 -z-10 bg-gradient-to-t from-slate-950 via-slate-950/20 to-transparent"
          />
          <div
            aria-hidden="true"
            className="animate-hero-glow absolute -right-24 top-0 -z-10 h-[34rem] w-[34rem] rounded-full bg-[radial-gradient(circle,rgba(37,99,235,0.38),transparent_65%)]"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 -z-10 opacity-[0.06]"
            style={{
              backgroundImage:
                "linear-gradient(to right, white 1px, transparent 1px), linear-gradient(to bottom, white 1px, transparent 1px)",
              backgroundSize: "64px 64px",
            }}
          />

          <div className="mx-auto w-full max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8 lg:py-24">
            <div className="grid items-center gap-12 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:gap-14">
              <div className="animate-hero-rise max-w-2xl">
                <Badge tone="blue">Bangladesh railway travel</Badge>
                <h1 className="mt-5 text-4xl font-semibold tracking-[-0.03em] text-white sm:text-5xl lg:text-[3.6rem] lg:leading-[1.05]">
                  Your journey, planned around{" "}
                  <span className="text-blue-300">real trains and real seats.</span>
                </h1>
                <p className="mt-5 max-w-xl text-base leading-7 text-slate-300 sm:text-lg">
                  Search live departures across Bangladesh, compare whole-journey
                  availability and hold the exact seats you choose with RailWay BD.
                </p>
                <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                  <Link href="#search" className={PRIMARY_CTA}>
                    Book your journey
                  </Link>
                  <Link href="/trains" className={SECONDARY_CTA}>
                    Browse all trains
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
                  <span className="rounded-full bg-emerald-500/10 px-2.5 py-1 text-[10px] font-medium uppercase tracking-wider text-emerald-300 ring-1 ring-inset ring-emerald-500/20">
                    Real data
                  </span>
                </div>

                <TrainSearch />

                <p className="mt-4 flex items-center gap-2 border-t border-white/10 pt-3 text-[11px] text-slate-500">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                  Station list, departures and availability come from the railway
                  database.
                </p>
              </div>
            </div>

            <div
              className="mt-12 grid grid-cols-3 gap-2 sm:gap-3"
              aria-label="Bangladesh railway photography"
            >
              {EXPERIENCES.map((experience) => (
                <figure
                  key={experience.src}
                  className="group relative overflow-hidden rounded-xl border border-white/10 bg-slate-900/40 sm:rounded-2xl"
                >
                  <div className="relative aspect-[4/3] sm:aspect-[16/7]">
                    <Image
                      src={experience.src}
                      alt={experience.alt}
                      fill
                      sizes="(max-width: 640px) 33vw, 30vw"
                      className="object-cover transition-transform duration-700 group-hover:scale-105"
                    />
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/10 to-transparent"
                    />
                    <figcaption className="absolute inset-x-0 bottom-0 truncate p-2 text-[10px] font-medium text-slate-200 sm:p-3 sm:text-xs">
                      {experience.title}
                    </figcaption>
                  </div>
                </figure>
              ))}
            </div>
          </div>
        </section>

        {/* All trains - real schedules from the public board API */}
        <section className="home-all-trains relative border-b border-white/5 bg-gradient-to-b from-slate-900/60 via-slate-950 to-slate-950 py-14 sm:py-16">
          <div
            aria-hidden="true"
            className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-blue-400/30 to-transparent"
          />
          <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div className="max-w-2xl">
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-blue-300">
                  Train schedules
                </p>
                <h2 className="mt-2 text-2xl font-semibold tracking-tight text-white sm:text-3xl">
                  Explore All Trains
                </h2>
                <p className="mt-2 text-sm leading-6 text-slate-400 sm:text-base">
                  Real schedules, fares and whole-journey availability from the
                  railway database. Use the full board for station, date and train
                  filters.
                </p>
              </div>
              <Link
                href="/trains"
                className="inline-flex h-10 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/5 px-4 text-sm font-medium text-slate-200 transition-colors hover:border-blue-400/30 hover:bg-blue-500/10 hover:text-blue-200"
              >
                View all trains →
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

        {/* Travel benefits */}
        <section className="border-b border-white/5 bg-slate-950 py-16 sm:py-20">
          <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <h2 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">
                Why travel with RailWay BD
              </h2>
              <p className="mt-2 text-sm text-slate-400 sm:text-base">
                Built around real railway data, secure payments and the details that
                matter on travel day.
              </p>
            </div>

            <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {BENEFITS.map(({ title, description, icon: Icon }) => (
                <div
                  key={title}
                  className="rounded-2xl border border-white/10 bg-slate-900/60 p-5"
                >
                  <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-500/10 text-blue-400 ring-1 ring-inset ring-blue-500/20">
                    <Icon className="h-5 w-5" />
                  </span>
                  <h3 className="mt-4 text-sm font-semibold text-white">{title}</h3>
                  <p className="mt-1.5 text-sm leading-6 text-slate-400">{description}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Journey experiences with real Bangladesh Railway photography */}
        <section
          id="journeys"
          className="scroll-mt-20 border-b border-white/5 bg-slate-900/40 py-16 sm:py-20"
        >
          <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <h2 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">
                Journey experiences
              </h2>
              <p className="mt-2 text-sm text-slate-400 sm:text-base">
                A glimpse of rail travel across Bangladesh, photographed on the
                network.
              </p>
            </div>

            <div className="mt-10 grid gap-5 md:grid-cols-3">
              {EXPERIENCES.map((experience) => (
                <figure
                  key={experience.src}
                  className="overflow-hidden rounded-2xl border border-white/10 bg-slate-950/60"
                >
                  <div className="relative aspect-[4/3] overflow-hidden">
                    <Image
                      src={experience.src}
                      alt={experience.alt}
                      fill
                      sizes="(max-width: 768px) 100vw, 33vw"
                      className="object-cover"
                    />
                  </div>
                  <figcaption className="p-5">
                    <h3 className="text-sm font-semibold text-white">
                      {experience.title}
                    </h3>
                    <p className="mt-1 text-sm text-slate-400">
                      {experience.description}
                    </p>
                  </figcaption>
                </figure>
              ))}
            </div>

            <p className="mt-6 text-xs text-slate-500">
              Photography from Wikimedia Commons, licensed CC BY-SA 4.0.
              Attribution details are included with the image assets.
            </p>
          </div>
        </section>

        {/* Route search - no invented popular routes */}
        <section className="border-b border-white/5 bg-slate-950 py-12 sm:py-14">
          <div className="mx-auto flex w-full max-w-7xl flex-col gap-5 px-4 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <h2 className="text-lg font-semibold text-white sm:text-xl">
                Route search without guesswork
              </h2>
              <p className="mt-1 text-sm text-slate-400">
                Pick any From and To station to see the trains that actually serve
                that pair on your date. No invented routes, prices or availability.
              </p>
            </div>
            <Link href="#search" className={SECONDARY_CTA}>
              Search a route
            </Link>
          </div>
        </section>

        {/* How it works */}
        <section className="bg-slate-950 py-16 sm:py-20">
          <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <h2 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">
                How it works
              </h2>
              <p className="mt-2 text-sm text-slate-400 sm:text-base">
                Three steps from planning to a confirmed seat.
              </p>
            </div>

            <ol className="mt-10 grid gap-4 md:grid-cols-3">
              {STEPS.map((step, index) => (
                <li
                  key={step.title}
                  className="rounded-2xl border border-white/10 bg-slate-900/60 p-6"
                >
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-blue-600 text-sm font-semibold text-white">
                    {index + 1}
                  </span>
                  <h3 className="mt-4 text-sm font-semibold text-white">{step.title}</h3>
                  <p className="mt-1.5 text-sm leading-6 text-slate-400">
                    {step.description}
                  </p>
                </li>
              ))}
            </ol>

            <p className="mt-6 text-xs text-slate-500">
              Search, train comparison and seat-held booking requests are live.
              Online payment is still being rolled out.
            </p>
          </div>
        </section>
      </main>
    </PublicShell>
  );
}
