import { PageLoader } from "@/components/ui/PageLoader";

/** Shown while a dashboard page loads. */
export default function DashboardLoading() {
  return (
    <main className="cms-content">
      <PageLoader />
    </main>
  );
}
