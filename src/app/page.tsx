import type { Metadata } from "next";
import Link from "next/link";
import { PublicShell } from "@/components/layout/public-shell";
import { TrainSearch } from "@/components/home/train-search";
import { Badge } from "@/components/ui/badge";
import {
  DashboardIcon,
  LockIcon,
  RouteIcon,
  StationIcon,
  TicketIcon,
  TrainIcon,
} from "@/components/ui/icons";

export const metadata: Metadata = {
  title: { absolute: "RailWay BD - Railway booking and travel planning" },
  description:
    "Discover a smarter and easier way to plan your railway journey with RailWay BD.",
};

const FEATURES = [
  {
    title: "Easy Booking",
    description:
      "Seat reservations are processed by the booking API with server-side validation.",
    icon: TicketIcon,
  },
  {
    title: "Secure Payments",
    description:
      "Payments run through the integrated SSLCommerz gateway with server-side verification.",
    icon: LockIcon,
  },
  {
    title: "Booking Management",
    description:
      "Bookings, cancellations and refunds are handled by the platform's booking services.",
    icon: DashboardIcon,
  },
  {
    title: "Convenient Travel Planning",
    description:
      "Station, route and schedule data keep journey planning grounded in the real network.",
    icon: RouteIcon,
  },
];

const STEPS = [
  {
    title: "Search Your Journey",
    description: "Pick your origin, destination and travel date.",
  },
  {
    title: "Choose Your Train",
    description: "Matching schedules and seats will be listed here once the search flow ships.",
  },
  {
    title: "Complete Your Booking",
    description: "Confirm passengers and pay securely from the booking screen.",
  },
];

const PRIMARY_CTA =
  "inline-flex h-11 items-center justify-center rounded-lg bg-blue-600 px-5 text-sm font-semibold text-white transition-colors hover:bg-blue-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-400";
const SECONDARY_CTA =
  "inline-flex h-11 items-center justify-center rounded-lg bg-slate-800 px-5 text-sm font-semibold text-slate-100 ring-1 ring-inset ring-white/10 transition-colors hover:bg-slate-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-400";

export default function HomePage() {
  return (
    <PublicShell>
      <main>
        {/* Hero */}
        <section className="relative overflow-hidden border-b border-white/5 bg-slate-950">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(37,99,235,0.22),transparent_55%),radial-gradient(ellipse_at_bottom_left,rgba(14,165,233,0.12),transparent_50%)]"
          />
          <div className="relative mx-auto grid w-full max-w-7xl items-center gap-12 px-4 py-16 sm:px-6 sm:py-20 lg:grid-cols-2 lg:px-8 lg:py-24">
            <div>
              <Badge tone="blue">Bangladesh railway travel</Badge>
              <h1 className="mt-5 text-4xl font-semibold tracking-tight text-white sm:text-5xl">
                Your Journey, Our Priority
              </h1>
              <p className="mt-5 max-w-xl text-base leading-7 text-slate-300 sm:text-lg">
                Discover a smarter and easier way to plan your railway journey with
                RailWay BD.
              </p>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <Link href="#search" className={PRIMARY_CTA}>
                  Book Your Journey
                </Link>
                <Link href="#popular-routes" className={SECONDARY_CTA}>
                  Explore Routes
                </Link>
              </div>
            </div>

            {/* Decorative journey card - no invented stations, prices or times. */}
            <div className="relative mx-auto w-full max-w-md lg:max-w-none">
              <div
                aria-hidden="true"
                className="absolute -inset-4 rounded-[2rem] bg-blue-500/10 blur-2xl"
              />
              <div className="relative overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-slate-900 via-slate-900 to-blue-950 p-6 shadow-2xl sm:p-8">
                <div
                  aria-hidden="true"
                  className="absolute -right-20 -top-20 h-56 w-56 rounded-full bg-blue-500/20 blur-3xl"
                />
                <div className="relative">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                      Journey planner
                    </span>
                    <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-500/15 text-blue-300 ring-1 ring-inset ring-blue-500/25">
                      <TrainIcon className="h-5 w-5" />
                    </span>
                  </div>

                  <div className="mt-10 flex items-center gap-2">
                    <div className="flex flex-col items-center gap-1.5">
                      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-500/15 text-blue-300 ring-1 ring-inset ring-blue-500/30">
                        <StationIcon className="h-4 w-4" />
                      </span>
                      <span className="text-[10px] uppercase tracking-wide text-slate-500">
                        Origin
                      </span>
                    </div>
                    <div className="relative h-px flex-1 bg-gradient-to-r from-blue-500/60 via-slate-500/40 to-blue-500/60">
                      <span className="absolute left-1/2 top-1/2 flex h-7 w-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-slate-900 text-blue-300 ring-1 ring-inset ring-white/10">
                        <TrainIcon className="h-4 w-4" />
                      </span>
                    </div>
                    <div className="flex flex-col items-center gap-1.5">
                      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-500/15 text-blue-300 ring-1 ring-inset ring-blue-500/30">
                        <StationIcon className="h-4 w-4" />
                      </span>
                      <span className="text-[10px] uppercase tracking-wide text-slate-500">
                        Destination
                      </span>
                    </div>
                  </div>

                  <div className="mt-10 space-y-3">
                    <div className="flex items-center justify-between rounded-xl border border-white/10 bg-slate-950/60 px-4 py-3">
                      <div>
                        <p className="text-[10px] uppercase tracking-wide text-slate-500">
                          Step 1
                        </p>
                        <p className="mt-0.5 text-sm text-slate-200">
                          Choose stations and a date
                        </p>
                      </div>
                      <RouteIcon className="h-5 w-5 text-blue-400" />
                    </div>
                    <div className="flex items-center justify-between rounded-xl border border-white/10 bg-slate-950/60 px-4 py-3">
                      <div>
                        <p className="text-[10px] uppercase tracking-wide text-slate-500">
                          Step 2
                        </p>
                        <p className="mt-0.5 text-sm text-slate-200">
                          Review matching schedules
                        </p>
                      </div>
                      <span className="rounded-full bg-slate-800 px-2.5 py-0.5 text-[10px] font-medium text-slate-400 ring-1 ring-inset ring-white/10">
                        Soon
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Train search */}
        <section
          id="search"
          className="scroll-mt-20 border-b border-white/5 bg-slate-900/40 py-16 sm:py-20"
        >
          <div className="mx-auto w-full max-w-5xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <h2 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">
                Find your train
              </h2>
              <p className="mt-2 text-sm text-slate-400 sm:text-base">
                Choose your stations and journey date. Station data is loaded from the
                live railway network when you are signed in.
              </p>
            </div>
            <div className="mt-8 rounded-2xl border border-white/10 bg-slate-950/60 p-4 shadow-xl sm:p-6">
              <TrainSearch />
            </div>
          </div>
        </section>

        {/* Popular routes */}
        <section
          id="popular-routes"
          className="scroll-mt-20 border-b border-white/5 bg-slate-950 py-16 sm:py-20"
        >
          <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <h2 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">
                Popular routes
              </h2>
              <p className="mt-2 text-sm text-slate-400 sm:text-base">
                Route data is currently served by the authenticated administration API,
                so a public route catalogue is not available yet.
              </p>
            </div>

            <div className="mt-8 rounded-2xl border border-dashed border-white/10 bg-slate-900/40 p-8 text-center sm:p-12">
              <RouteIcon className="mx-auto h-8 w-8 text-blue-400" />
              <h3 className="mt-4 text-base font-semibold text-white">
                Public route browsing is coming soon
              </h3>
              <p className="mx-auto mt-1 max-w-md text-sm text-slate-400">
                Once public route data is available, popular journeys will be listed
                here. Nothing is shown yet rather than inventing routes or prices.
              </p>
              <Link href="#search" className={`${SECONDARY_CTA} mt-6`}>
                Start with a journey search
              </Link>
            </div>
          </div>
        </section>

        {/* Features */}
        <section className="border-b border-white/5 bg-slate-900/40 py-16 sm:py-20">
          <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <h2 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">
                Built for the whole journey
              </h2>
              <p className="mt-2 text-sm text-slate-400 sm:text-base">
                The platform combines travel planning with the operations behind it.
              </p>
            </div>

            <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {FEATURES.map(({ title, description, icon: Icon }) => (
                <div
                  key={title}
                  className="rounded-2xl border border-white/10 bg-slate-950/60 p-5"
                >
                  <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-500/10 text-blue-400 ring-1 ring-inset ring-blue-500/20">
                    <Icon className="h-5 w-5" />
                  </span>
                  <h3 className="mt-4 text-sm font-semibold text-white">{title}</h3>
                  <p className="mt-1.5 text-sm leading-6 text-slate-400">{description}</p>
                </div>
              ))}
            </div>

            <p className="mt-6 text-xs text-slate-500">
              Booking, payment and management APIs are in place; passenger-facing booking
              screens are being rolled out.
            </p>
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
              Train search results and the passenger booking screens are not available in
              this build yet.
            </p>
          </div>
        </section>
      </main>
    </PublicShell>
  );
}
