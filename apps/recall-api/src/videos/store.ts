import type { VideoType } from "@dosinex/recall";
import { AwsClient, AwsV4Signer } from "aws4fetch";
import type { Env } from "../config/config.js";

/* Private storage for videos, behind one narrow port. The browser sends and fetches files with addresses made here. */

export interface VideoStore {
  /** An address that takes one file of exactly this type and size, for a quarter of an hour. */
  upload(key: string, type: VideoType, bytes: number): Promise<string>;
  /** An address to watch it for an hour, or to download it when a file name is given. */
  open(key: string, type: VideoType, fileName?: string): Promise<string>;
  /** How big the stored file is, or null when there is none. */
  size(key: string): Promise<number | null>;
  /** Removing something that is not there is fine. */
  remove(key: string): Promise<void>;
}
export const VIDEO_STORE = Symbol("VIDEO_STORE");

/** Cloudflare R2, which speaks S3. The bucket has no public address: nothing in it opens without a signed one. */
export class R2Store implements VideoStore {
  private readonly client: AwsClient;
  constructor(
    private readonly keys: { accessKeyId: string; secretAccessKey: string },
    private readonly bucket: string,
  ) {
    this.client = new AwsClient({ ...keys, service: "s3", region: "auto", retries: 2 });
  }
  static from(env: Env): R2Store | null {
    const { R2_ENDPOINT, R2_BUCKET, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY } = env;
    if (!R2_ENDPOINT || !R2_BUCKET || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY) return null;
    return new R2Store(
      { accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY },
      `${R2_ENDPOINT.replace(/\/$/, "")}/${R2_BUCKET}`,
    );
  }
  private async sign(method: "PUT" | "GET", url: URL, seconds: number, headers: Record<string, string> = {}) {
    url.searchParams.set("X-Amz-Expires", String(seconds));
    const signer = new AwsV4Signer({
      ...this.keys,
      service: "s3",
      region: "auto",
      method,
      url: url.toString(),
      headers,
      signQuery: true,
      // The size and type are part of the signature, so the address takes nothing but the file that was announced.
      allHeaders: true,
    });
    // Storage checks the address as RFC 3986 writes it, where a space is %20 and never a plus.
    return (await signer.sign()).url.toString().replaceAll("+", "%20");
  }
  private at = (key: string) => new URL(`${this.bucket}/${key}`);

  upload(key: string, type: VideoType, bytes: number) {
    return this.sign("PUT", this.at(key), 900, { "content-type": type, "content-length": String(bytes) });
  }
  open(key: string, type: VideoType, fileName?: string) {
    const url = this.at(key);
    url.searchParams.set("response-content-type", type);
    if (fileName)
      url.searchParams.set(
        "response-content-disposition",
        `attachment; filename="video"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
      );
    return this.sign("GET", url, 3600);
  }
  private async ask(method: "HEAD" | "DELETE", key: string) {
    const res = await this.client.fetch(this.at(key).toString(), { method, signal: AbortSignal.timeout(15_000) });
    await res.body?.cancel().catch(() => undefined);
    if (!res.ok && res.status !== 404) throw new Error(`storage answered ${res.status} to ${method}`);
    return res;
  }
  async size(key: string) {
    const res = await this.ask("HEAD", key);
    return res.status === 404 ? null : Number(res.headers.get("content-length"));
  }
  async remove(key: string) {
    await this.ask("DELETE", key);
  }
}

/** Sends, reads and removes a tiny file the way a browser would, so a wrong key shows in the log at start-up. */
export async function tryStore(store: VideoStore): Promise<void> {
  const key = `check/${crypto.randomUUID()}`;
  const body = new Uint8Array([1, 2, 3, 4]);
  const sent = await fetch(await store.upload(key, "video/mp4", body.length), {
    method: "PUT",
    headers: { "Content-Type": "video/mp4" },
    body,
    signal: AbortSignal.timeout(15_000),
  });
  if (!sent.ok) throw new Error(`storage answered ${sent.status} to PUT`);
  try {
    if ((await store.size(key)) !== body.length) throw new Error("storage gave back a different size");
    const got = await fetch(await store.open(key, "video/mp4", "a check é.mp4"), {
      signal: AbortSignal.timeout(15_000),
    });
    if (!got.ok) throw new Error(`storage answered ${got.status} to GET`);
    await got.body?.cancel();
  } finally {
    await store.remove(key);
  }
}
