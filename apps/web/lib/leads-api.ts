import "server-only";
import type { Lead } from "@/content/schemas";
import { api, ApiError } from "./api";

/* The signed-in professional's enquiries, served by the API (apps/api/src/leads). */

export type LeadPage = { items: Lead[]; total: number; page: number; pageSize: number; totalPages: number };

/** `page` starts at 1. */
export const listMyLeads = (email: string, page: number, pageSize = 20) =>
  api<LeadPage>(email, "v1/me/leads", { query: { page, pageSize } });

export const myUnreadLeads = async (email: string) => (await api<{ count: number }>(email, "v1/me/leads/unread")).count;

/** False when there is no such enquiry on the person's page. */
export async function markMyLeadRead(email: string, id: string): Promise<boolean> {
  try {
    await api<void>(email, `v1/me/leads/${encodeURIComponent(id)}/read`, { method: "POST" });
    return true;
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return false;
    throw err;
  }
}

export const markAllMyLeadsRead = (email: string) => api<void>(email, "v1/me/leads/read-all", { method: "POST" });
