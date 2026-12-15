import { RailwayLoader } from "@/components/ui/railway-loader";

export default function DashboardLoading() {
  return (
    <div className="flex min-h-[50vh] items-center justify-center py-16">
      <RailwayLoader variant="inline" label="Loading your dashboard..." />
    </div>
  );
}
