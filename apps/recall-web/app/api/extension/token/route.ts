import type { NextRequest } from "next/server";
import { forward, preflight } from "@/lib/extension";

export const OPTIONS = preflight;
export const POST = (request: NextRequest) => forward(request, "/v1/extension/token", "POST");
export const DELETE = (request: NextRequest) => forward(request, "/v1/extension/token", "DELETE");
