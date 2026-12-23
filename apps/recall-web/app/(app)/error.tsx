"use client";

import { Trouble } from "@/components/trouble";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return <Trouble reset={reset} home="/home" />;
}
