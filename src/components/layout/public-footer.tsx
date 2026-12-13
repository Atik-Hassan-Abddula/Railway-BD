import Link from "next/link";
import { getDashboardPath, type SessionUser } from "@/lib/auth-navigation";
import { TrainIcon } from "@/components/ui/icons";

export interface PublicFooterProps {
  user: SessionUser | null;
  loading: boolean;
}

const LINK_CLASS = "text-sm text-slate-400 transition-colors hover:text-white";

export function PublicFooter({ user, loading }: PublicFooterProps) {
  return (
    <footer className="border-t border-white/10 bg-slate-950">
      <div className="mx-auto grid w-full max-w-7xl gap-10 px-4 py-12 sm:px-6 lg:grid-cols-[1.4fr_1fr_1fr] lg:px-8">
        <div>
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-500/15 text-blue-400 ring-1 ring-inset ring-blue-500/25">
              <TrainIcon className="h-5 w-5" />
            </span>
            <span className="text-sm font-semibold text-white">RailWay BD</span>
          </Link>
          <p className="mt-4 max-w-sm text-sm text-slate-400">
            A railway booking and administration platform for journeys across Bangladesh.
          </p>
        </div>

        <div>
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Useful links
          </h2>
          <ul className="mt-3 space-y-2">
            <li>
              <Link href="/" className={LINK_CLASS}>
                Home
              </Link>
            </li>
            <li>
              <Link href="/trains" className={LINK_CLASS}>
                Trains
              </Link>
            </li>
            <li>
              <Link href="/#search" className={LINK_CLASS}>
                Search trains
              </Link>
            </li>
            {!loading && !user ? (
              <>
                <li>
                  <Link href="/login" className={LINK_CLASS}>
                    Login
                  </Link>
                </li>
                <li>
                  <Link href="/register" className={LINK_CLASS}>
                    Register
                  </Link>
                </li>
              </>
            ) : null}
            {!loading && user ? (
              <li>
                <Link href={getDashboardPath(user.role)} className={LINK_CLASS}>
                  Dashboard
                </Link>
              </li>
            ) : null}
          </ul>
        </div>

        <div>
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">About</h2>
          <p className="mt-3 text-sm text-slate-400">
            RailWay BD combines journey planning with an administration workspace for
            stations, routes, trains and railway operations.
          </p>
          <p className="mt-3 text-sm text-slate-400">
            Need help? Use the RailWay BD assistant or sign in to your dashboard for
            booking support.
          </p>
        </div>
      </div>

      <div className="border-t border-white/10">
        <div className="mx-auto flex w-full max-w-7xl flex-col gap-1 px-4 py-4 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <p>© RailWay BD. All rights reserved.</p>
          <p>Built for railway travel across Bangladesh.</p>
        </div>
      </div>
    </footer>
  );
}
