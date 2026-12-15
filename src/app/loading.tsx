import { RailwayLoader } from "@/components/ui/railway-loader";

export default function Loading() {
  return (
    <div className="flex min-h-[60vh] flex-1 items-center justify-center bg-slate-950 px-4 py-16">
      <RailwayLoader variant="inline" label="Loading your next stop..." />
    </div>
  );
}
