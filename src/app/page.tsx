import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { PublicShell } from "@/components/layout/public-shell";
import { TrainSearch } from "@/components/home/train-search";
import { Badge } from "@/components/ui/badge";
import {
  LockIcon,
  RouteIcon,
  StationIcon,
  TicketIcon,
} from "@/components/ui/icons";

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
      "Passenger booking and payment screens are the next phase of the rollout.",
  },
];

export default function HomePage() {
  return (
    <PublicShell>
      <main>
        {/* Hero with the real search */}
        <section className="relative isolate overflow-hidden border-b border-white/5">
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
            className="absolute inset-0 -z-10 bg-gradient-to-r from-slate-950 via-slate-950/85 to-slate-950/40"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_top_right,rgba(37,99,235,0.3),transparent_55%)]"
          />

          <div className="mx-auto w-full max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8 lg:py-24">
            <div className="max-w-3xl">
              <Badge tone="blue">Bangladesh railway travel</Badge>
              <h1 className="mt-5 text-4xl font-semibold tracking-tight text-white sm:text-5xl lg:text-6xl">
                Your Journey, Our Priority
              </h1>
              <p className="mt-5 max-w-2xl text-base leading-7 text-slate-200 sm:text-lg">
                Discover a smarter and easier way to plan your railway journey with
                RailWay BD.
              </p>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <Link href="#search" className={PRIMARY_CTA}>
                  Book Your Journey
                </Link>
                <Link href="#journeys" className={SECONDARY_CTA}>
                  Explore Journey Experiences
                </Link>
              </div>
            </div>

            <div
              id="search"
              className="mt-10 scroll-mt-24 rounded-2xl border border-white/10 bg-slate-950/80 p-4 shadow-2xl backdrop-blur sm:p-6"
            >
              <div className="mb-4 flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <h2 className="text-base font-semibold text-white">Find your train</h2>
                  <p className="text-xs text-slate-400">
                    Choose stations and a date to see real departures.
                  </p>
                </div>
                <p className="text-xs text-slate-500">Asia/Dhaka time</p>
              </div>
              <TrainSearch />
            </div>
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
              Search and train comparison are live. Online booking and payment
              screens are being rolled out.
            </p>
          </div>
        </section>
      </main>
    </PublicShell>
  );
}
