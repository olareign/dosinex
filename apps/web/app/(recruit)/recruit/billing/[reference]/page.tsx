import { notFound } from "next/navigation";
import { ReceiptView } from "@/components/billing/ReceiptView";
import { myReceipt } from "@/lib/billing-api";
import { getRecruitContext } from "@/lib/recruit-context";
import "@/styles/billing.css";

export const metadata = { title: "Receipt" };

export default async function RecruiterReceiptPage({ params }: { params: Promise<{ reference: string }> }) {
  const { email, recruiter } = await getRecruitContext();
  const receipt = await myReceipt(email, (await params).reference);
  if (!receipt) notFound();
  return (
    <main className="rc-page">
      <ReceiptView receipt={receipt} name={`${recruiter.name}, ${recruiter.company}`} back="/recruit/billing" />
    </main>
  );
}
