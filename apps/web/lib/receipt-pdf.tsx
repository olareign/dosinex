import "server-only";
import path from "node:path";
import { Document, Image, Page, renderToBuffer, StyleSheet, Text, View } from "@react-pdf/renderer";
import { formatNaira, PRODUCTS, receiptLabel } from "@/content/billing";
import type { Receipt } from "./billing-api";
import { FONT_DIR } from "./pdf-fonts";

const INK = "#0f172a";
const MUTED = "#475569";
const LINE = "#e2e8f0";
const s = StyleSheet.create({
  page: { padding: 48, fontFamily: "Arimo", fontSize: 11, lineHeight: 1.45, color: INK },
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" },
  title: { fontSize: 22, fontWeight: "bold", lineHeight: 1.2 },
  muted: { color: MUTED },
  total: { marginTop: 36, paddingVertical: 20, borderTop: `1 solid ${LINE}`, borderBottom: `1 solid ${LINE}` },
  amount: { fontSize: 30, fontWeight: "bold", lineHeight: 1.2, marginTop: 2 },
  line: { paddingVertical: 9, borderBottom: `1 solid ${LINE}` },
  bold: { fontWeight: "bold" },
  foot: { marginTop: 28, color: MUTED, fontSize: 10 },
});

/** Printed in Lagos time, whoever opens it: a file cannot follow the reader's own clock. */
const when = (iso: string, time = false) =>
  new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Lagos",
    day: "numeric",
    month: "long",
    year: "numeric",
    ...(time ? { hour: "2-digit", minute: "2-digit" } : {}),
  }).format(new Date(iso));

const Line = ({ label, value, strong }: { label: string; value: string; strong?: boolean }) => (
  <View style={[s.row, s.line]}>
    <Text style={strong ? s.bold : s.muted}>{label}</Text>
    <Text style={[{ maxWidth: 330, textAlign: "right" }, ...(strong ? [s.bold] : [])]}>{value}</Text>
  </View>
);

export function renderReceipt({ payment: p, from, until }: Receipt, name: string): Promise<Buffer> {
  const product = PRODUCTS[p.product];
  const off = p.discountKobo ?? 0;
  const number = p.receiptNo ? receiptLabel(p.receiptNo) : "";
  return renderToBuffer(
    <Document title={`Dosinex receipt ${number}`.trim()} author="Dosinex" creator="Dosinex">
      <Page size="A4" style={s.page}>
        <View style={s.row}>
          {/* eslint-disable-next-line jsx-a11y/alt-text -- a PDF picture, which takes no alt text */}
          <Image src={path.join(FONT_DIR, "..", "..", "public", "brand", "dosinex-logo.png")} style={{ width: 118 }} />
          <View style={{ alignItems: "flex-end" }}>
            <Text style={s.title}>Receipt</Text>
            {number !== "" && <Text style={s.muted}>{number}</Text>}
          </View>
        </View>
        <View style={s.total}>
          <Text style={[s.bold, { color: "#15803d" }]}>Paid</Text>
          <Text style={s.amount}>{formatNaira(p.amountKobo)}</Text>
          <Text style={s.muted}>{when(p.settledAt ?? p.createdAt, true)} (Lagos time)</Text>
        </View>
        <View style={{ marginTop: 14 }}>
          <Line label={`${product.name}, ${product.days} days`} value={formatNaira(p.amountKobo + off)} strong />
          <Line label="Covers" value={`${when(from)} to ${when(until)}`} />
          {off > 0 && <Line label="Referral reward" value={`-${formatNaira(off)}`} />}
          <Line label="Total paid" value={formatNaira(p.amountKobo)} strong />
          <Line label="Paid by" value={`${name}\n${p.email}`} />
          <Line label="Paid through" value="Paystack" />
          <Line label="Paystack reference" value={p.reference} />
        </View>
        <Text style={s.foot}>One payment for one plan. It does not renew by itself. dosinex.com</Text>
      </Page>
    </Document>,
  );
}
