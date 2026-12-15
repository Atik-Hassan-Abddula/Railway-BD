import { Suspense } from "react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { PublicShell } from "@/components/layout/public-shell";
import { TrainSearch } from "@/components/home/train-search";
import { PopularRoutes } from "@/components/home/popular-routes";
import { TrainScheduleBoard } from "@/components/trains/train-schedule-board";
import { CalendarIcon, LockIcon, RouteIcon, TicketIcon, TrainIcon } from "@/components/ui/icons";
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
  "inline-flex h-12 items-center justify-center rounded-xl bg-blue-600 px-6 text-sm font-semibold text-white shadow-lg shadow-blue-950/40 transition-all hover:-translate-y-0.5 hover:bg-blue-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300";
const SECONDARY_CTA =
  "inline-flex h-12 items-center justify-center rounded-xl border border-white/15 bg-white/5 px-6 text-sm font-semibold text-white backdrop-blur transition-all hover:-translate-y-0.5 hover:border-cyan-300/30 hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300";

const DESTINATIONS = [
  {
    name: "Cox's Bazar",
    note: "Coastal escape by rail connection",
    image: "/images/home/scene-from-bangladesh-railway-train-7.jpg",
    alt: "Green scenic view from a Bangladesh Railway journey",
  },
  {
    name: "Chattogram",
    note: "Port city journeys and business travel",
    image: "/images/home/bangladesh-railway-3.jpg",
    alt: "Bangladesh Railway train on the tracks",
  },
  {
    name: "Sylhet",
    note: "Tea-garden routes and serene getaways",
    image: "/images/home/bangladesh-railway-train-05.jpg",
    alt: "Bangladesh Railway passenger train in service",
  },
  {
    name: "Rajshahi",
    note: "North Bengal connections",
    image: "/images/home/bangladesh-railway-train-at-parbotipur-station.jpg",
    alt: "Bangladesh Railway train at Parbotipur station",
  },
];

const BENEFITS = [
  {
    title: "Easy Ticket Booking",
    description: "Search real departures, choose your seats, and complete booking in a clear step-by-step flow.",
    icon: TicketIcon,
  },
  {
    title: "Secure Payments",
    description: "SSLCommerz payment handling and server-validated booking safeguards protect your transaction.",
    icon: LockIcon,
  },
  {
    title: "Convenient Journey Search",
    description: "Find trains by station pair and journey date using live railway schedule data.",
    icon: RouteIcon,
  },
  {
    title: "Booking Management",
    description: "Track bookings, view details, and manage your travel from your dashboard.",
    icon: CalendarIcon,
  },
];

const STEPS = [
  {
    title: "Search Your Train",
    description: "Choose your from/to stations and journey date to see real available departures.",
    icon: RouteIcon,
  },
  {
    title: "Select Your Journey",
    description: "Compare schedules and fares, then pick the seats that fit your trip.",
    icon: TrainIcon,
  },
  {
    title: "Complete Your Booking",
    description: "Confirm passenger details and complete secure payment to finalize your booking.",
    icon: TicketIcon,
  },
];

export default function HomePage() {
  return (
    <PublicShell>
      <main className="overflow-x-hidden">
        {/* Hero */}
        <section className="hero-dark relative isolate overflow-hidden border-b border-white/10 bg-slate-950">
          <Image
            src="/images/home/bangladesh-railway-train-05.jpg"
            alt="Bangladesh Railway passenger train ready for departure"
            fill
            priority
            sizes="100vw"
            className="-z-20 object-cover object-center"
          />
          <div aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-r from-slate-950 via-slate-950/88 to-slate-950/35" />
          <div aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-t from-slate-950 via-slate-950/25 to-slate-950/20" />
          <div aria-hidden="true" className="absolute -left-24 top-16 -z-10 h-96 w-96 rounded-full bg-blue-600/25 blur-3xl" />
          <div aria-hidden="true" className="absolute right-0 top-0 -z-10 h-72 w-72 rounded-full bg-cyan-400/10 blur-3xl" />

          <div className="mx-auto grid w-full max-w-7xl gap-10 px-4 py-16 sm:px-6 sm:py-20 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:items-end lg:gap-12 lg:px-8 lg:py-24">
            <div className="max-w-2xl">
              <p className="inline-flex items-center rounded-full border border-cyan-300/20 bg-cyan-400/10 px-4 py-1.5 text-[11px] font-semibold uppercase tracking-[0.24em] text-cyan-200 backdrop-blur">
                Premium Railway Travel
              </p>
              <h1 className="mt-6 text-4xl font-semibold tracking-[-0.04em] text-white sm:text-5xl lg:text-[3.8rem] lg:leading-[1.05]">
                Discover Bangladesh,
                <span className="block text-cyan-300">One Journey at a Time.</span>
              </h1>
              <p className="mt-6 max-w-xl text-base leading-7 text-slate-200 sm:text-lg">
                Experience comfortable railway journeys across Bangladesh. Search real departures, choose your seats, and book with confidence on a platform built for modern travelers.
              </p>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <Link href="#search" className={PRIMARY_CTA}>
                  Book Your Ticket
                </Link>
                <Link href="/trains" className={SECONDARY_CTA}>
                  Browse Trains
                </Link>
              </div>

              <div className="mt-10 grid max-w-lg grid-cols-3 gap-4 border-t border-white/15 pt-6">
                {[
                  ["Live schedules", "Real departures"],
                  ["Secure booking", "Protected payments"],
                  ["Local time", "Asia/Dhaka"],
                ].map(([value, label]) => (
                  <div key={label}>
                    <p className="text-sm font-semibold text-white">{value}</p>
                    <p className="mt-1 text-[11px] uppercase tracking-wider text-slate-400">{label}</p>
                  </div>
                ))}
              </div>
            </div>

            <div id="search" className="scroll-mt-24">
              <div className="rounded-3xl border border-white/15 bg-slate-950/72 p-5 shadow-2xl shadow-blue-950/50 ring-1 ring-white/5 backdrop-blur-xl sm:p-6">
                <div aria-hidden="true" className="mb-5 h-px bg-gradient-to-r from-transparent via-cyan-300/70 to-transparent" />
                <div className="mb-5 flex items-start gap-3">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-500/15 text-cyan-300 ring-1 ring-inset ring-blue-400/25">
                    <TrainIcon className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.18em] text-cyan-300">Plan your trip</p>
                    <h2 className="mt-1 text-xl font-semibold text-white">Search trains</h2>
                    <p className="mt-1 text-sm text-slate-400">Choose stations and a journey date to see real departures.</p>
                  </div>
                </div>
                <TrainSearch />
                <p className="mt-4 border-t border-white/10 pt-4 text-[11px] leading-5 text-slate-500">
                  Station options, schedules, fares, and availability come from live RailWay BD data.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Popular destinations */}
        <section className="border-b border-white/5 bg-slate-950 py-16 sm:py-20">
          <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-[0.22em] text-cyan-300">Popular destinations</p>
              <h2 className="mt-2 text-3xl font-semibold tracking-tight text-white sm:text-4xl">Discover Bangladesh by rail</h2>
              <p className="mt-3 text-sm leading-6 text-slate-400 sm:text-base">
                From vibrant cities to peaceful landscapes, Bangladesh has a journey for every traveler. Explore destinations and search real train availability for your route.
              </p>
            </div>

            <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {DESTINATIONS.map((place, index) => (
                <article
                  key={place.name}
                  className={cn(
                    "group relative overflow-hidden rounded-2xl border border-white/10 bg-slate-900",
                    index === 0 && "sm:col-span-2 lg:col-span-2",
                  )}
                >
                  <div className={cn("relative min-h-[260px]", index === 0 ? "sm:min-h-[320px]" : "sm:min-h-[260px]")}>
                    <Image
                      src={place.image}
                      alt={place.alt}
                      fill
                      sizes={index === 0 ? "(max-width: 1024px) 100vw, 50vw" : "(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"}
                      className="object-cover transition-transform duration-700 group-hover:scale-[1.03]"
                    />
                    <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/30 to-transparent" />
                    <div className="absolute inset-x-0 bottom-0 p-5">
                      <p className="text-lg font-semibold text-white">{place.name}</p>
                      <p className="mt-1 text-sm text-slate-300">{place.note}</p>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Real routes from data */}
        <section className="border-b border-white/5 bg-slate-900/40 py-16 sm:py-20">
          <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div className="max-w-2xl">
                <p className="text-xs font-semibold uppercase tracking-[0.22em] text-blue-300">Live route data</p>
                <h2 className="mt-2 text-3xl font-semibold tracking-tight text-white sm:text-4xl">Popular routes right now</h2>
                <p className="mt-3 text-sm leading-6 text-slate-400 sm:text-base">
                  These route cards are grouped from real public departures in RailWay BD. Open one to search that station pair.
                </p>
              </div>
              <Link href="/trains" className="inline-flex h-11 items-center justify-center rounded-xl border border-white/10 bg-white/5 px-5 text-sm font-medium text-slate-200 transition-colors hover:border-cyan-300/30 hover:bg-white/10">
                View all trains
              </Link>
            </div>
            <div className="mt-10">
              <PopularRoutes />
            </div>
          </div>
        </section>

        {/* Featured trains / real schedule board */}
        <section className="border-b border-white/5 bg-slate-950 py-16 sm:py-20">
          <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div className="max-w-2xl">
                <p className="text-xs font-semibold uppercase tracking-[0.22em] text-cyan-300">Featured trains</p>
                <h2 className="mt-2 text-3xl font-semibold tracking-tight text-white sm:text-4xl">Upcoming departures</h2>
                <p className="mt-3 text-sm leading-6 text-slate-400 sm:text-base">
                  Real schedules, fares, and whole-journey availability from the railway database. No invented departures.
                </p>
              </div>
              <Link href="/trains" className={SECONDARY_CTA}>
                Full Schedule Board
              </Link>
            </div>
            <Suspense fallback={<p className="rounded-2xl border border-white/10 bg-slate-900/50 p-8 text-center text-sm text-slate-400">Loading train schedules...</p>}>
              <TrainScheduleBoard compact />
            </Suspense>
          </div>
        </section>

        {/* Why choose */}
        <section className="border-b border-white/5 bg-gradient-to-b from-slate-900/60 to-slate-950 py-16 sm:py-20">
          <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-[0.22em] text-cyan-300">Why choose RailWay BD</p>
              <h2 className="mt-2 text-3xl font-semibold tracking-tight text-white sm:text-4xl">Built for a better journey</h2>
              <p className="mt-3 text-sm leading-6 text-slate-400 sm:text-base">
                A premium booking experience with the practical features travelers actually need.
              </p>
            </div>
            <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {BENEFITS.map(({ title, description, icon: Icon }) => (
                <article key={title} className="rounded-2xl border border-white/10 bg-slate-950/60 p-6 transition duration-300 hover:-translate-y-1 hover:border-cyan-400/20 hover:bg-slate-900/80">
                  <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-500/10 text-cyan-300 ring-1 ring-inset ring-blue-400/20">
                    <Icon className="h-5 w-5" />
                  </span>
                  <h3 className="mt-5 text-base font-semibold text-white">{title}</h3>
                  <p className="mt-2 text-sm leading-6 text-slate-400">{description}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* How it works */}
        <section className="border-b border-white/5 bg-slate-950 py-16 sm:py-20">
          <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-[0.22em] text-blue-300">How it works</p>
              <h2 className="mt-2 text-3xl font-semibold tracking-tight text-white sm:text-4xl">Book in three simple steps</h2>
            </div>
            <div className="mt-10 grid gap-5 lg:grid-cols-3">
              {STEPS.map((step, index) => {
                const Icon = step.icon;
                return (
                  <div key={step.title} className="relative rounded-2xl border border-white/10 bg-slate-900/50 p-6">
                    <div className="flex items-center gap-4">
                      <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-cyan-500 text-white shadow-lg shadow-blue-950/30">
                        <Icon className="h-5 w-5" />
                      </span>
                      <span className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">Step {index + 1}</span>
                    </div>
                    <h3 className="mt-5 text-lg font-semibold text-white">{step.title}</h3>
                    <p className="mt-2 text-sm leading-6 text-slate-400">{step.description}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Gallery / CTA */}
        <section className="bg-slate-950 py-16 sm:py-20">
          <div className="mx-auto grid w-full max-w-7xl gap-6 px-4 sm:px-6 lg:grid-cols-[1fr_1fr] lg:px-8">
            <div className="relative overflow-hidden rounded-3xl border border-white/10 min-h-[320px]">
              <Image
                src="/images/home/bangladesh-railway-train-at-parbotipur-station.jpg"
                alt="Bangladesh Railway train at Parbotipur station"
                fill
                sizes="(max-width: 1024px) 100vw, 50vw"
                className="object-cover"
              />
              <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/30 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 p-6 sm:p-8">
                <p className="text-xs font-semibold uppercase tracking-[0.22em] text-cyan-300">Real Bangladesh rail travel</p>
                <h2 className="mt-2 text-2xl font-semibold text-white sm:text-3xl">Your next station is waiting.</h2>
                <p className="mt-2 max-w-md text-sm leading-6 text-slate-300">Plan with real schedules, clear fares, and a booking flow designed for confidence.</p>
                <div className="mt-5">
                  <Link href="#search" className={PRIMARY_CTA}>Book Your Ticket</Link>
                </div>
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {[
                { src: "/images/home/bangladesh-railway-3.jpg", alt: "Bangladesh Railway train on a line", title: "The Network", text: "Connecting destinations across Bangladesh." },
                { src: "/images/home/scene-from-bangladesh-railway-train-7.jpg", alt: "Scenic view from a Bangladesh Railway train", title: "The View", text: "Comfortable journeys with unforgettable scenery." },
              ].map((item) => (
                <figure key={item.src} className="relative min-h-[220px] overflow-hidden rounded-3xl border border-white/10">
                  <Image src={item.src} alt={item.alt} fill sizes="(max-width: 640px) 100vw, 25vw" className="object-cover" />
                  <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/20 to-transparent" />
                  <figcaption className="absolute inset-x-0 bottom-0 p-5">
                    <p className="text-sm font-semibold text-white">{item.title}</p>
                    <p className="mt-1 text-xs text-slate-300">{item.text}</p>
                  </figcaption>
                </figure>
              ))}
              <div className="rounded-3xl border border-white/10 bg-gradient-to-br from-blue-600/20 to-cyan-500/10 p-6 sm:col-span-2">
                <p className="text-sm font-semibold text-white">Photo credits</p>
                <p className="mt-2 text-xs leading-5 text-slate-400">
                  Railway photography by Wasiul Bahar, Mahbubur, and Rafsanahmed (Wikimedia Commons, CC BY-SA 4.0). Stored locally with attribution in <span className="font-mono text-slate-300">public/images/home/ATTRIBUTION.md</span>.
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>
    </PublicShell>
  );
}

