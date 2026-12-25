"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** The bar at the top was drawn before the payment settled. Draws the page again so the new plan's tag is there. */
export function RefreshOnce() {
  const router = useRouter();
  useEffect(() => router.refresh(), [router]);
  return null;
}
