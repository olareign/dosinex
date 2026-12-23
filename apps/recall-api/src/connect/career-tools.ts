import { Inject, Injectable } from "@nestjs/common";
import { CAREER_PROMPT, PASTE_MAX, PasteInput } from "@dosinex/recall";
import { toNodeHandler } from "@modelcontextprotocol/node";
import { createMcpHandler, McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { ENV, type Env } from "../config/config.js";
import { MemoryService } from "../memory/memory.service.js";
import { ApiProblem } from "../problem.js";
import type { Caller } from "./connect.service.js";

const GUIDE = `${CAREER_PROMPT}

When it is ready, show it to the person and ask if you may send it. Only when they say yes, call submit_career_memory
with the whole text, in at most ${PASTE_MAX.toLocaleString("en")} characters. Recall keeps nothing until they have checked it there.`;

const say = (text: string) => ({ content: [{ type: "text" as const, text }] });
/** Failures come back as words the AI app can pass on. Anything unexpected keeps its details to itself. */
async function reply(job: () => Promise<string>) {
  try {
    return say(await job());
  } catch (err) {
    if (err instanceof ApiProblem) return { ...say((err.getResponse() as { message: string }).message), isError: true };
    console.error("[mcp] failed:", err instanceof Error ? err.name : "unknown");
    return { ...say("Something went wrong in Recall. Try again in a minute."), isError: true };
  }
}

/** The three things a connected app can do. None of them returns anything the person has stored. */
@Injectable()
export class CareerTools {
  constructor(
    @Inject(MemoryService) private readonly memory: MemoryService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  /** The official SDK speaks the protocol: a fresh server for each call, holding only this caller. */
  readonly handle = toNodeHandler(
    createMcpHandler(({ authInfo }) => this.server(authInfo?.extra?.caller as Caller), {
      onerror: (err) => console.error("[mcp] refused:", err.name),
    }),
    { onerror: (err) => console.error("[mcp] failed:", err.name) },
  );

  private server(caller: Caller): McpServer {
    const review = `${this.env.RECALL_WEB_URL}/memory?state=waiting`;
    const server = new McpServer(
      { name: "dosinex-recall", title: "Dosinex Recall", version: "1.0.0" },
      {
        instructions:
          "Sends a person's career history to Dosinex Recall, where they check it before it is used for interview practice. Start with get_career_guide.",
      },
    );
    server.registerTool(
      "get_career_guide",
      {
        title: "Read the career guide",
        description:
          "How to write the person's career history for Recall: the headings to use and what to leave out. Read this first.",
        annotations: { readOnlyHint: true, openWorldHint: false },
      },
      () => say(GUIDE),
    );
    server.registerTool(
      "submit_career_memory",
      {
        title: "Send career history to Recall",
        description:
          "Sends the career history you wrote with the guide. Show it to the person and get their yes first. It waits in Recall until they have checked it.",
        inputSchema: z.object({
          text: PasteInput.shape.text.describe("The whole career history, in Markdown, written as the guide says"),
        }),
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
      },
      ({ text }) =>
        reply(async () => {
          const sent = await this.memory.fromApp(caller.me, caller.name, text);
          return sent.repeated
            ? `Recall already has this text, so nothing was added. Import id: ${sent.import.id}. The person can check it at ${review}`
            : `Recall has it and is sorting it now. Nothing is used until the person has checked it at ${review}. Import id: ${sent.import.id}`;
        }),
    );
    server.registerTool(
      "get_import_status",
      {
        title: "See how an import is going",
        description:
          "Says whether Recall has finished sorting what was sent and how many items wait for the person to check. It never returns the items.",
        inputSchema: z.object({
          import_id: z
            .uuid("Use the import id that submit_career_memory gave you")
            .optional()
            .describe("The id submit_career_memory gave you. Leave it out for the newest one"),
        }),
        annotations: { readOnlyHint: true, openWorldHint: false },
      },
      ({ import_id }) =>
        reply(async () => {
          const found = await this.memory.importFor(caller.me, import_id);
          if (!found) return "There is no such import. Send career history with submit_career_memory first.";
          if (found.status === "failed") return `It could not be sorted. ${found.problem ?? ""}`.trim();
          if (found.status !== "ready") return "Recall is still sorting it. This usually takes under a minute.";
          const { waiting } = await this.memory.counts(caller.me);
          return `Sorted: ${found.itemCount} found. ${waiting} in all ${waiting === 1 ? "waits" : "wait"} for the person to check at ${review}`;
        }),
    );
    return server;
  }
}
