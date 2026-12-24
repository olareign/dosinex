import { makeInstall } from "@dosinex/recall/install";

export const app = makeInstall(async (report) => {
  const res = await fetch("/api/app", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(report),
  });
  return res.ok;
});
