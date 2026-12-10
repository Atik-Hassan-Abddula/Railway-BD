import { redirect } from "next/navigation";
import { ROLES } from "@/config/roles.config";
import { getVisibleNavItems } from "@/lib/admin-nav";
import { getCurrentUser } from "@/lib/session";
import { AdminShell } from "@/components/layout/admin-shell";

export const instant = false;

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  // Passengers use the passenger-facing app, not the administration shell.
  if (user.role === ROLES.PASSENGER) redirect("/");

  return (
    <AdminShell
      user={{ name: user.name, email: user.email, role: user.role }}
      navItems={getVisibleNavItems(user.role)}
    >
      {children}
    </AdminShell>
  );
}
