import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getPostLoginPath } from "@/lib/auth-navigation";
import { getCurrentUser } from "@/lib/session";
import { PublicShell } from "@/components/layout/public-shell";
import { RegisterForm } from "@/components/auth/register-form";

export const instant = false;

export const metadata: Metadata = { title: "Create account" };

export default async function RegisterPage() {
  const user = await getCurrentUser();
  if (user) redirect(getPostLoginPath(user.role));

  return (
    <PublicShell footer={false}>
      <main className="flex flex-1 bg-slate-950">
        <div className="mx-auto grid w-full max-w-[1600px] flex-1 lg:min-h-[calc(100vh-4rem)] lg:grid-cols-2">
          {/* Image side */}
          <section className="relative hidden overflow-hidden border-r border-white/10 lg:block">
            <Image
              src="/images/auth/ice3-fahlenbach.jpg"
              alt="ICE 3 high-speed train on the line near Fahlenbach, Germany"
              fill
              priority
              sizes="50vw"
              className="object-cover object-center"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/35 to-slate-950/20"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-r from-slate-950/25 to-transparent"
            />
            <div className="relative flex h-full flex-col justify-between p-10 xl:p-14">
              <Link href="/" className="inline-flex w-fit items-center gap-2 rounded-full border border-white/15 bg-slate-950/25 px-4 py-2 text-xs font-semibold uppercase tracking-[0.22em] text-white backdrop-blur">
                <span className="h-2 w-2 rounded-full bg-cyan-300" />
                RailWay BD
              </Link>

              <div className="max-w-xl">
                <p className="text-xs font-semibold uppercase tracking-[0.24em] text-cyan-200">
                  Start your journey
                </p>
                <h2 className="mt-4 text-4xl font-semibold tracking-tight text-white xl:text-5xl">
                  Travel smarter,
                  <span className="block text-cyan-300">one ticket at a time.</span>
                </h2>
                <p className="mt-4 max-w-md text-base leading-7 text-slate-200">
                  Create your RailWay BD account to search trains, reserve seats, and manage your bookings with ease.
                </p>
                <p className="mt-8 text-[11px] text-slate-400">
                  Photo: Sebastian Terfloth, Wikimedia Commons (CC BY-SA 2.5).
                </p>
              </div>
            </div>
          </section>

          {/* Form side */}
          <section className="flex items-center justify-center px-4 py-10 sm:px-6 sm:py-14 lg:px-10 xl:px-16">
            <div className="w-full max-w-md">
              <div className="mb-8 lg:mb-10">
                <p className="text-xs font-semibold uppercase tracking-[0.22em] text-cyan-300">
                  Create account
                </p>
                <h1 className="mt-3 text-3xl font-semibold tracking-tight text-white sm:text-4xl">
                  Join RailWay BD
                </h1>
                <p className="mt-3 text-sm leading-6 text-slate-400">
                  Register with your details to start booking railway journeys.
                </p>
              </div>

              <div className="rounded-3xl border border-white/10 bg-slate-900/70 p-6 shadow-2xl shadow-black/25 backdrop-blur sm:p-8">
                <RegisterForm />
              </div>

              <p className="mt-6 text-center text-xs text-slate-500">
                Passenger registration only. Staff roles are assigned by administrators.
              </p>
            </div>
          </section>
        </div>
      </main>
    </PublicShell>
  );
}
