import { PageSkeleton } from "@/components/ui/Skeleton";

export default function Loading() {
  return (
    <main className="rc-page hr">
      <PageSkeleton kind="overview" />
    </main>
  );
}
