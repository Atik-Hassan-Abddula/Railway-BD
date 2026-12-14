import { ROLES } from "@/config/roles.config";
import { getCurrentUser } from "@/lib/session";
import { PassengerShell } from "@/components/layout/passenger-shell";

export const instant = false;

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getCurrentUser();

  // Let page-level guards handle redirects with route-specific `next` targets.
  if (!user || user.role !== ROLES.PASSENGER) {
    return <>{children}</>;
  }

  return (
    <PassengerShell user={{ name: user.name, email: user.email }}>
      {children}
    </PassengerShell>
  );
}
