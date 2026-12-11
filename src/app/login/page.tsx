import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getPostLoginPath, safeNextPath } from "@/lib/auth-navigation";
import { getCurrentUser } from "@/lib/session";
import { PublicShell } from "@/components/layout/public-shell";
import { LoginForm } from "@/components/auth/login-form";
import { CheckIcon, TrainIcon } from "@/components/ui/icons";

export const instant = false;

export const metadata: Metadata = { title: "Sign in" };

const HIGHLIGHTS = [
  "Public journey planning with live station data",
  "Role-aware access to the administration workspace",
  "Secure email and password authentication",
];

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
      <main className="flex flex-1 items-center bg-slate-950 px-4 py-12 sm:px-6">
        <div className="mx-auto grid w-full max-w-6xl items-center gap-12 lg:grid-cols-2">
          <section className="hidden lg:block">
            <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-500/15 text-blue-400 ring-1 ring-inset ring-blue-500/25">
              <TrainIcon className="h-6 w-6" />
            </span>
            <h2 className="mt-5 text-3xl font-semibold tracking-tight text-white">
              Welcome back to RailWay BD
            </h2>
            <p className="mt-3 max-w-md text-sm leading-6 text-slate-400">
              Sign in to load your journey tools and, for railway staff, the
              administration workspace your role is authorized for.
            </p>
            <ul className="mt-8 space-y-3">
              {HIGHLIGHTS.map((highlight) => (
                <li key={highlight} className="flex items-start gap-3 text-sm text-slate-300">
                  <CheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-blue-400" />
                  {highlight}
                </li>
              ))}
            </ul>
          </section>

          <section className="mx-auto w-full max-w-md">
            <div className="rounded-2xl border border-white/10 bg-slate-900/80 p-6 shadow-xl sm:p-8">
              <LoginForm nextPath={nextPath} />
            </div>
          </section>
        </div>
      </main>
    </PublicShell>
  );
}
