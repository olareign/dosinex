import { PageLoader } from "@/components/ui/PageLoader";

/** Shown while a recruit page loads. */
export default function RecruitLoading() {
  return (
    <main className="rc-page hr">
      <PageLoader />
    </main>
  );
}
