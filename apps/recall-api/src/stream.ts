import type { Problem } from "@dosinex/recall";
import type { Response } from "express";
import { problemFrom } from "./problem.js";

/** Answers one JSON line at a time: what `job` sends along the way, then what it hands back, or the problem it met. */
export async function inLines<Line extends object>(
  res: Response,
  job: (send: (line: Line) => void) => Promise<Line>,
): Promise<void> {
  const send = (line: Line | { problem: Problem }) => {
    if (!res.headersSent)
      res.writeHead(200, {
        "Content-Type": "application/x-ndjson; charset=utf-8",
        "Cache-Control": "no-store, no-transform",
        "X-Accel-Buffering": "no",
      });
    // Someone who left the page still gets their answer saved; there is just nobody to write to.
    if (!res.destroyed) res.write(`${JSON.stringify(line)}\n`);
  };
  try {
    send(await job(send));
    res.end();
  } catch (err) {
    // Before the first line this is an ordinary failure with its own status.
    if (!res.headersSent) throw err;
    send({ problem: problemFrom(err).body });
    res.end();
  }
}
