import type { NextRequest } from "next/server";
import { forward, preflight } from "@/lib/extension";

export const OPTIONS = preflight;
export const GET = (request: NextRequest) => forward(request, "/v1/extension/cues", "GET");
