import { NextResponse } from "next/server";
import { receiptLabel } from "@/content/billing";
import { getUserRecord } from "@/lib/accounts";
import { auth } from "@/lib/auth";
import { myReceipt } from "@/lib/billing-api";
import { renderReceipt } from "@/lib/receipt-pdf";
import { recruiters } from "@/lib/store";

/** The signed-in person's own receipt as a PDF. Someone else's reads the same as one that does not exist. */
export async function GET(_request: Request, { params }: { params: Promise<{ reference: string }> }) {
  const email = (await auth())?.user?.email?.toLowerCase();
  if (!email) return NextResponse.json({ error: "Sign in again to download your receipt." }, { status: 401 });
  const receipt = await myReceipt(email, (await params).reference);
  if (!receipt) return NextResponse.json({ error: "We could not find that receipt." }, { status: 404 });
  const buyer = (await getUserRecord(email)) ?? (await recruiters().get(email));
  const pdf = await renderReceipt(receipt, buyer?.name ?? email);
  const { receiptNo, reference } = receipt.payment;
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="Dosinex-receipt-${receiptNo ? receiptLabel(receiptNo) : reference}.pdf"`,
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
