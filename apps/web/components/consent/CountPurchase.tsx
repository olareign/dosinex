"use client";

import { useEffect } from "react";
import { tracker } from "@/lib/track";

/** Tells Google Analytics about a payment that went through. Nothing is sent without the visitor's yes. */
export function CountPurchase({
  reference,
  amountKobo,
  item,
}: {
  reference: string;
  amountKobo: number;
  item: string;
}) {
  useEffect(() => tracker.purchase({ reference, amountKobo, item }), [reference, amountKobo, item]);
  return null;
}
