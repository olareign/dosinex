import type { INestApplication } from "@nestjs/common";
import type { CvFacts, CvList, SessionStart } from "@dosinex/recall";
import { signToken } from "@dosinex/recall/tokens";
import { createApp } from "../create-app.js";
import { Database } from "../database/database.js";
import type { DosinexPort, LetterOut, LetterSaid, PaySaid } from "../dosinex/dosinex.port.js";
import type { Brain } from "../brain/brain.js";
import { LettersService } from "../letters/letters.service.js";
import { SortWorker } from "../memory/sort-worker.js";
import type { VideoStore } from "../videos/store.js";
import type { Voice } from "../voice/voice.port.js";

export const SECRETS = { web: "w".repeat(40), shared: "d".repeat(40) };
export const STATE = "s".repeat(32);
export const TESTERS = ["ada@example.com", "ben@example.com"];

export type Reply<T> = { status: number; body: T };
export type Caller = {
  get<T = any>(path: string): Promise<Reply<T>>;
  post<T = any>(path: string, body?: unknown): Promise<Reply<T>>;
  put<T = any>(path: string, body?: unknown): Promise<Reply<T>>;
  patch<T = any>(path: string, body?: unknown): Promise<Reply<T>>;
  del<T = any>(path: string): Promise<Reply<T>>;
};

/** Dosinex as Recall sees it: each person's CVs, and one published page. Counts what was read. */
export class StubDosinex implements DosinexPort {
  lists: Record<string, CvList> = {};
  facts: Record<string, Record<string, CvFacts>> = {};
  pages: Record<string, CvFacts> = {};
  down = false;
  /** Email to password, and who gave which name. */
  passwords: Record<string, string> = {};
  private pass(email: string, state: string, name = "") {
    return signToken({ aud: "recall-handoff", sub: email, name, state, secret: SECRETS.shared });
  }
  async signIn(email: string, input: { password: string; state: string }) {
    this.up();
    return [this.passwords[email], this.recallPasswords[email]].includes(input.password)
      ? this.pass(email, input.state)
      : null;
  }
  /** Passwords chosen for Recall alone. */
  recallPasswords: Record<string, string> = {};
  async signUp(email: string, input: { name: string; password: string; state: string; confirmed: boolean }) {
    this.up();
    const has = this.passwords[email];
    if (has && input.confirmed) this.recallPasswords[email] = input.password;
    else if (has && has !== input.password) return null;
    else this.passwords[email] = input.password;
    return this.pass(email, input.state, input.name);
  }
  /** What Paystack would say, by reference. Tests change it. */
  said: Record<string, PaySaid> = {};
  opened: { email: string; reference: string; amountKobo: number; back: string }[] = [];
  payOff = false;
  async payStart(email: string, input: { reference: string; amountKobo: number; back: string }) {
    this.up();
    if (this.payOff) return { refused: "off" as const };
    this.opened.push({ email, ...input });
    return { url: `https://checkout.paystack.test/${input.reference}` };
  }
  async payCheck(reference: string) {
    this.up();
    return (
      this.said[reference] ?? { status: "other" as const, amountKobo: 0, currency: "NGN", reference, providerId: "" }
    );
  }
  /** Emails sent, and how the next ones go. */
  letters: ({ to: string } & LetterOut)[] = [];
  letterSays: LetterSaid | "nothing" = "sent";
  async letter(to: string, letter: LetterOut) {
    this.up();
    if (this.letterSays === "nothing") throw new Error("no answer");
    if (this.letterSays === "sent") this.letters.push({ to, ...letter });
    return this.letterSays;
  }
  reads: string[] = [];
  private up() {
    if (this.down) throw new Error("down");
  }
  async list(email: string) {
    this.up();
    return this.lists[email] ?? { page: null, cvs: [] };
  }
  async cv(email: string, id: string) {
    this.up();
    this.reads.push(`${email}:${id}`);
    return this.facts[email]?.[id] ?? null;
  }
  async page(_email: string, slug: string) {
    this.up();
    this.reads.push(`page:${slug}`);
    return this.pages[slug] ?? null;
  }
}

export type Harness = Awaited<ReturnType<typeof startApp>>;

export async function startApp(
  over: {
    env?: Record<string, string>;
    brain?: Brain;
    dosinex?: DosinexPort;
    voice?: Voice;
    videos?: VideoStore;
    port?: number;
  } = {},
) {
  const app: INestApplication = await createApp(
    {
      NODE_ENV: "test",
      DATABASE_URL: "pglite:memory",
      RECALL_WEB_SECRET: SECRETS.web,
      DOSINEX_SHARED_SECRET: SECRETS.shared,
      DOSINEX_API_URL: "http://dosinex.test",
      RECALL_TESTERS: TESTERS.join(","),
      DEMO_ENABLED: "true",
      RATE_LIMIT: "100000",
      ...over.env,
    },
    { brain: over.brain, dosinex: over.dosinex ?? new StubDosinex(), voice: over.voice, videos: over.videos },
  );
  await app.listen(over.port ?? 0, "127.0.0.1");
  // A test that is busy for a few seconds would otherwise reuse a connection the server has just closed.
  app.getHttpServer().keepAliveTimeout = 120_000;
  const base = (await app.getUrl()).replace("[::1]", "127.0.0.1");

  const call = async (method: string, path: string, body: unknown, headers: Record<string, string>) => {
    const res = await fetch(base + path, {
      method,
      headers: { "Content-Type": "application/json", ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await res.text();
    return { status: res.status, body: text ? JSON.parse(text) : undefined };
  };
  const as = (token: string | null, web: string | null = SECRETS.web): Caller => {
    const headers = {
      ...(web !== null && { "x-recall-web": web }),
      ...(token !== null && { Authorization: `Bearer ${token}` }),
    };
    return {
      get: (p) => call("GET", p, undefined, headers),
      post: (p, b = {}) => call("POST", p, b, headers),
      put: (p, b = {}) => call("PUT", p, b, headers),
      patch: (p, b = {}) => call("PATCH", p, b, headers),
      del: (p) => call("DELETE", p, undefined, headers),
    };
  };
  const handoff = (email: string, over: object = {}) =>
    signToken({ aud: "recall-handoff", sub: email, name: "Ada Obi", state: STATE, secret: SECRETS.shared, ...over });
  const signIn = async (email: string) => {
    const r = await as(null).post<SessionStart>("/v1/auth/handoff", { token: handoff(email), state: STATE });
    if (r.status !== 201) throw new Error(`sign-in answered ${r.status}`);
    return Object.assign(as(r.body.token), { token: r.body.token });
  };
  /** Dosinex's server asking for an admin. Every call carries a fresh token, as the real one does. */
  const admin = (over: object = {}): Caller => {
    const now = () =>
      as(signToken({ aud: "dosinex-admin", sub: "owner@example.com", secret: SECRETS.shared, ...over }), null);
    return {
      get: (p) => now().get(p),
      post: (p, b) => now().post(p, b),
      put: (p, b) => now().put(p, b),
      patch: (p, b) => now().patch(p, b),
      del: (p) => now().del(p),
    };
  };
  return {
    app,
    admin,
    as,
    handoff,
    signIn,
    base,
    db: app.get(Database),
    /** Sends every email that is due, and waits for it. */
    post: () => app.get(LettersService).sendDue(),
    drain: () => app.get(SortWorker).drain(),
    close: () => app.close(),
  };
}

export const HISTORY = `## 1. Roles
### Backend engineer
Organisation: Kudi Pay
Dates: 2021 to 2025
Looked after payouts for 400 sellers.
Source: I told you

## 2. Projects
### One login for the seller app
Moved the seller app to one login. I wrote the token service in Go. Sign-in complaints fell by 60%.
Source: seen in our work

## 3. Skills and tools
### PostgreSQL
Used daily for four years, mostly on the ledger.
Source: you are inferring

## 4. Decisions and problems
### The night payouts ran twice
The payout job restarted and some sellers were paid twice. I stopped the queue first, so nothing else could go out. I found that a payout had no key of its own, and added one. It has not happened again. I learned to test restarts on purpose.
Source: I told you

## 5. Working style and goals
### Calm on call
Not known
`;
