import { redirect } from "next/navigation";
import { PERMISSIONS } from "@/config/permissions.config";
import { hasPermission } from "@/lib/permissions";
import { getCurrentUser } from "@/lib/session";
import { InventoryManagement } from "@/components/inventory/inventory-management";

export const instant = false;

export default async function JourneyInventoryPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  if (!hasPermission(user.role, PERMISSIONS.INVENTORY_READ)) {
    return (
      <section className="rounded-xl border border-red-500/20 bg-red-500/5 p-6">
        <h1 className="text-lg font-semibold text-white">Access denied</h1>
        <p className="mt-1 text-sm text-slate-400">
          You do not have permission to view journey inventory.
        </p>
      </section>
    );
  }

  return (
    <InventoryManagement
      canManage={hasPermission(user.role, PERMISSIONS.INVENTORY_MANAGE)}
    />
  );
}
