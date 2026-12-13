"use client";

import type { ReactNode } from "react";
import { useSession } from "@/lib/auth-client";
import { toSessionUser } from "@/lib/auth-navigation";
import { PublicFooter } from "@/components/layout/public-footer";
import { PublicNavbar } from "@/components/layout/public-navbar";
import { ChatWidget } from "@/components/chat/chat-widget";

export interface PublicShellProps {
  children: ReactNode;
  /** Auth pages keep the navbar but skip the full marketing footer. */
  footer?: boolean;
}

/**
 * Public page frame. One session hook feeds both the navbar and the footer so
 * login/sign-up/sign-out state stays consistent across the whole shell.
 */
export function PublicShell({ children, footer = true }: PublicShellProps) {
  const { data, isPending } = useSession();
  const user = toSessionUser(data?.user);

  return (
    <div className="flex min-h-screen flex-col bg-slate-950 font-sans text-slate-100">
      <PublicNavbar user={user} loading={isPending} />
      <div className="flex flex-1 flex-col">{children}</div>
      {footer ? <PublicFooter user={user} loading={isPending} /> : null}
      <ChatWidget signedIn={Boolean(user)} />
    </div>
  );
}
