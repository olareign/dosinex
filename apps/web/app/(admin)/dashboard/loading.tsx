import { PageSkeleton } from "@/components/ui/Skeleton";

export default function Loading() {
  return (
    <main className="cms-content">
      <PageSkeleton kind="overview" />
    </main>
  );
}
