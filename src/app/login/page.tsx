import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getPostLoginPath, safeNextPath } from "@/lib/auth-navigation";
import { getCurrentUser } from "@/lib/session";
import { PublicShell } from "@/components/layout/public-shell";
import { LoginForm } from "@/components/auth/login-form";

export const instant = false;

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const params = await searchParams;
  const nextPath = safeNextPath(params.next);
  const user = await getCurrentUser();
  if (user) redirect(getPostLoginPath(user.role, nextPath));

  return (
    <PublicShell footer={false}>
      <main className="flex flex-1 bg-slate-950">
        <div className="mx-auto grid w-full max-w-[1440px] flex-1 lg:min-h-[calc(100vh-4rem)] lg:grid-cols-[1.05fr_0.95fr]">
          {/* Image side */}
          <section className="relative hidden overflow-hidden border-r border-white/10 lg:block">
            <Image
              src="/images/home/bangladesh-railway-train-at-parbotipur-station.jpg"
              alt="Bangladesh Railway train at Parbotipur station in Bangladesh"
              fill
              priority
              sizes="55vw"
              className="object-cover object-center"
            />
            <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-slate-950/88 via-slate-950/28 to-slate-950/15" />
            <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-r from-slate-950/10 to-slate-950/20" />
            <div className="relative flex h-full flex-col justify-between p-10 xl:p-12">
              <Link href="/" className="inline-flex w-fit items-center gap-2 rounded-full border border-white/15 bg-slate-950/30 px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.22em] text-white backdrop-blur">
                <span className="h-2 w-2 rounded-full bg-cyan-300" />
                RailWay BD
              </Link>
              <div className="max-w-lg">
                <p className="text-xs font-semibold uppercase tracking-[0.24em] text-cyan-200">Bangladesh Railway</p>
                <h2 className="mt-4 text-4xl font-semibold tracking-tight text-white xl:text-5xl">
                  Welcome back
                  <span className="block text-cyan-300">to the journey.</span>
                </h2>
                <p className="mt-4 max-w-md text-sm leading-7 text-slate-200">
                  Sign in to search trains, manage bookings, and travel across Bangladesh with confidence.
                </p>
              </div>
            </div>
          </section>

          {/* Form side */}
          <section className="relative flex items-center justify-center px-4 py-8 sm:px-6 sm:py-10 lg:px-10">
            {/* Subtle supporting visual detail (image 3) */}
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
              <Image
                src="/images/home/bangladesh-railway-3.jpg"
                alt=""
                fill
                sizes="45vw"
                className="object-cover opacity-[0.07]"
              />
              <div className="absolute inset-0 bg-gradient-to-b from-slate-950/60 via-slate-950/85 to-slate-950" />
            </div>

            <div className="relative w-full max-w-[420px]">
              <div className="mb-6">
                <p className="text-xs font-semibold uppercase tracking-[0.22em] text-cyan-300">Secure sign in</p>
                <h1 className="mt-2 text-2xl font-semibold tracking-tight text-white sm:text-3xl">Sign in to RailWay BD</h1>
                <p className="mt-2 text-sm text-slate-400">Access your account and continue your journey.</p>
              </div>

              <div className="rounded-2xl border border-white/10 bg-slate-900/80 p-5 shadow-xl shadow-black/20 backdrop-blur sm:p-6">
                <LoginForm nextPath={nextPath} showHeader={false} />
              </div>
            </div>
          </section>
        </div>
      </main>
    </PublicShell>
  );
}
