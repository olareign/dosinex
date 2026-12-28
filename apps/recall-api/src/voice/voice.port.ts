/* Speech, behind one narrow port: turning what someone says into words, and reading a question out loud. */

export interface Voice {
  /** An address the person's browser may use once, for at most `seconds`. It holds no key. */
  listen(seconds: number): Promise<string>;
  /** The text as sound (MP3), arriving while it is still being made. */
  speak(text: string, signal: AbortSignal): Promise<ReadableStream<Uint8Array>>;
}
export const VOICE = Symbol("VOICE");

/** ElevenLabs. The key stays on this server: a browser only ever gets a token that works once. */
export class ElevenLabsVoice implements Voice {
  constructor(
    private readonly key: string,
    private readonly voiceId: string,
    private readonly base: string,
  ) {}
  private async post(path: string, body: unknown, signal: AbortSignal): Promise<Response> {
    const res = await fetch(new URL(path, this.base), {
      method: "POST",
      headers: { "xi-api-key": this.key, "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
    });
    if (res.ok) return res;
    await res.body?.cancel().catch(() => undefined);
    throw new Error(`the voice service answered ${res.status}`);
  }
  async listen(seconds: number): Promise<string> {
    const res = await this.post(
      `/v1/single-use-token/realtime_scribe?max_session_duration_seconds=${seconds}`,
      undefined,
      AbortSignal.timeout(6000),
    );
    const { token } = (await res.json()) as { token?: unknown };
    if (typeof token !== "string" || !token) throw new Error("the voice service sent no token");
    const at = new URL("/v1/speech-to-text/realtime", this.base.replace(/^http/, "ws"));
    at.search = new URLSearchParams({
      model_id: "scribe_v3_live",
      token,
      audio_format: "pcm_16000",
      language_code: "en",
      // The service works out when someone has finished speaking, so help starts at once and not after a fixed silence.
      commit_strategy: "turn_prediction",
      vad_silence_threshold_secs: "1.2",
      // Half a second is enough when it already sounds finished. Only an unfinished sentence gets the full wait.
      end_of_turn_silence_ms: "500",
    }).toString();
    return at.toString();
  }
  async speak(text: string, signal: AbortSignal): Promise<ReadableStream<Uint8Array>> {
    const res = await this.post(
      `/v1/text-to-speech/${this.voiceId}/stream?output_format=mp3_44100_64`,
      { text, model_id: "eleven_flash_v2_5", language_code: "en" },
      signal,
    );
    if (!res.body) throw new Error("the voice service sent no sound");
    return res.body;
  }
}
