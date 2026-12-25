import { notFound } from "next/navigation";
import { ReceiptView } from "@/components/billing/ReceiptView";
import { myReceipt } from "@/lib/billing-api";
import { getCmsContext } from "@/lib/cms-data";
import "@/styles/billing.css";

export const metadata = { title: "Receipt" };

export default async function ReceiptPage({ params }: { params: Promise<{ reference: string }> }) {
  const { email, draft } = await getCmsContext();
  const receipt = await myReceipt(email, (await params).reference);
  if (!receipt) notFound();
  return (
    <main className="cms-content">
      <ReceiptView receipt={receipt} name={draft.profile.name} back="/dashboard/billing" />
    </main>
  );
}
