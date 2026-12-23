import "server-only";
import type { Me } from "@dosinex/recall";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { cookies } from "next/headers";
import { api, ApiError, SESSION } from "./api";

/** Who is signed in, or null. */
export const currentPerson = cache(async (): Promise<Me | null> => {
  if (!(await cookies()).has(SESSION)) return null;
  try {
    return await api<Me>("/v1/me");
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) return null;
    throw err;
  }
});
export async function requirePerson(): Promise<Me> {
  return (await currentPerson()) ?? redirect("/sign-in?ended=1");
}
/** Reads for a page: signed out goes to the front door, something gone shows the 404 page, the rest the error page. */
export async function load<T>(path: string): Promise<T> {
  try {
    return await api<T>(path);
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) redirect("/sign-in?ended=1");
    if (err instanceof ApiError && err.status === 404) notFound();
    throw err;
  }
}
