import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";

/*
 * Optional helpers that run after an upload has been stored, never in the way of it:
 * - transcribe: a recorded answer to text with Whisper on Groq (GROQ_API_KEY). Without the key the browser's own live
 *   transcript (when the browser has one) is what the recruiter sees.
 * - snapshotFlags: a camera snapshot described as plain notes ("No one in view", "More than one person in view",
 *   "A phone is visible") with Claude (ANTHROPIC_API_KEY). Notes only: never a fail, the recruiter decides.
 * Neither ever receives anything but the media itself: no names, emails or ids.
 */

const GROQ_URL = "https://api.groq.com/openai/v1/audio/transcriptions";

export async function transcribe(
  key: string,
  mime: string,
  bytes: Buffer,
  fetchFn: typeof fetch = fetch,
): Promise<string | null> {
  const ext = mime.includes("mp4")
    ? "mp4"
    : mime.includes("ogg")
      ? "ogg"
      : mime.includes("mpeg")
        ? "mp3"
        : mime.includes("wav")
          ? "wav"
          : "webm";
  const form = new FormData();
  form.append("file", new Blob([new Uint8Array(bytes)], { type: mime }), `answer.${ext}`);
  form.append("model", "whisper-large-v3-turbo");
  form.append("response_format", "json");
  const res = await fetchFn(GROQ_URL, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}` },
    body: form,
    signal: AbortSignal.timeout(60_000),
  });
  if (!res.ok) {
    console.error(`[media] transcription answered ${res.status}`);
    return null;
  }
  const body = z.object({ text: z.string() }).safeParse(await res.json());
  return body.success ? body.data.text.trim() : null;
}

const Seen = z.object({ people: z.number().int().min(0).max(20), phone: z.boolean() });

/** Notes about a camera snapshot, or null when the check could not be made. */
export async function snapshotFlags(
  client: Pick<Anthropic, "messages">,
  mime: string,
  bytes: Buffer,
): Promise<string[] | null> {
  const msg = await client.messages.create({
    model: "claude-haiku-5-5",
    max_tokens: 100,
    messages: [
      {
        role: "user",
        content: [
          {
            type: "image",
            source: {
              type: "base64",
              media_type: mime as "image/jpeg" | "image/png" | "image/webp",
              data: bytes.toString("base64"),
            },
          },
          {
            type: "text",
            text: 'This is a webcam snapshot from someone taking an online test. Answer with JSON only, no other text: {"people": <how many people you can see>, "phone": <true if a mobile phone is clearly visible>}.',
          },
        ],
      },
    ],
  });
  const text = msg.content.find((c) => c.type === "text");
  if (!text || text.type !== "text") return null;
  const json = /\{[\s\S]*\}/.exec(text.text)?.[0];
  if (!json) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    return null;
  }
  const seen = Seen.safeParse(parsed);
  if (!seen.success) return null;
  return flagsFrom(seen.data);
}

export function flagsFrom(s: z.infer<typeof Seen>): string[] {
  const out: string[] = [];
  if (s.people === 0) out.push("No one in view");
  if (s.people > 1) out.push("More than one person in view");
  if (s.phone) out.push("A phone is visible");
  return out;
}

export const anthropicClient = (key: string) => new Anthropic({ apiKey: key, maxRetries: 1, timeout: 30_000 });
