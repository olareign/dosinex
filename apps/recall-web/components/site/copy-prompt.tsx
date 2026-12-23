"use client";

import { useFeedback } from "@/components/feedback";

export function CopyPrompt({ prompt }: { prompt: string }) {
  const { toast } = useFeedback();
  return (
    <button
      type="button"
      className="b p"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(prompt);
          toast("Copied. Paste it into your AI app, then sign in and bring the answer back");
        } catch {
          toast("Your browser did not allow copying. Sign in and copy the prompt from Add history.", true);
        }
      }}
    >
      Copy the prompt
    </button>
  );
}
