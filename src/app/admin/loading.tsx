import { RailwayLoader } from "@/components/ui/railway-loader";

export default function AdminLoading() {
  return (
    <div className="flex min-h-[50vh] items-center justify-center py-16">
      <RailwayLoader variant="inline" label="Loading admin workspace..." />
    </div>
  );
}
