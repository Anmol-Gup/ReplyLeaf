import type { SupabaseClient } from "@supabase/supabase-js";
import { parseWorkflowSettings } from "./workflow-settings";

// A chat the owner answered goes back to the assistant after a quiet spell (Settings > Workflows > Human handoff), so silenced chats do
// not pile up. A request the owner has NOT answered yet stays on the list: it never resumes by itself.
export type QuietInput = {
  handling: string;
  open: { source: string; updatedAt: string; createdAt: string } | null;
  lastOwnerMessageAt: string | null;
  resolvedAt: string | null;
};

export function shouldResume(c: QuietInput, hours: number, now: Date): boolean {
  if (!hours || c.handling !== "human_active") return false;
  const replied = c.open && c.lastOwnerMessageAt && c.lastOwnerMessageAt >= c.open.createdAt;
  if (c.open && c.open.source !== "owner" && !replied) return false; // the customer is still waiting for a first answer
  const times = [c.lastOwnerMessageAt, c.open ? c.open.updatedAt : c.resolvedAt].filter((t): t is string => Boolean(t)).map((t) => Date.parse(t));
  return times.length > 0 && now.getTime() - Math.max(...times) >= hours * 3_600_000;
}

async function resumeOne(db: SupabaseClient, clientId: string, conversationId: string, hours: number, now: Date): Promise<boolean> {
  const [open, mine, done] = await Promise.all([
    db.from("handoff_requests").select("id, source, created_at, updated_at").eq("client_id", clientId).eq("conversation_id", conversationId).neq("status", "resolved").maybeSingle(),
    db.from("messages").select("created_at").eq("client_id", clientId).eq("conversation_id", conversationId).eq("sender", "human").order("created_at", { ascending: false }).limit(1).maybeSingle(),
    db.from("handoff_requests").select("resolved_at").eq("client_id", clientId).eq("conversation_id", conversationId).eq("status", "resolved").order("resolved_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  const failed = open.error ?? mine.error ?? done.error;
  if (failed) throw new Error(`auto resume failed: ${failed.message}`);
  const o = open.data;
  const quiet = shouldResume({
    handling: "human_active",
    open: o ? { source: o.source as string, createdAt: o.created_at as string, updatedAt: o.updated_at as string } : null,
    lastOwnerMessageAt: (mine.data?.created_at as string | undefined) ?? null,
    resolvedAt: (done.data?.resolved_at as string | undefined) ?? null,
  }, hours, now);
  if (!quiet) return false;
  const { error } = o
    ? await db.rpc("set_handoff_status", { p_client_id: clientId, p_handoff_id: o.id, p_action: "resume_ai", p_assignee: null })
    : await db.from("conversations").update({ handling: "bot", failed_answer_count: 0, updated_at: now.toISOString() }).eq("id", conversationId).eq("client_id", clientId);
  if (error) throw new Error(`auto resume failed: ${error.message}`);
  await db.from("pending_messages").delete().eq("client_id", clientId).eq("conversation_id", conversationId);
  return true;
}

const hoursFor = async (db: SupabaseClient, clientId: string) => {
  const { data } = await db.from("clients").select("workflow_settings").eq("id", clientId).maybeSingle();
  return parseWorkflowSettings(data?.workflow_settings).handoff.resumeAfterHours;
};

/** Called as a customer's message arrives, before it is recorded, so the assistant answers that very message. */
export async function resumeIfQuiet(db: SupabaseClient, clientId: string, phone: string, now = new Date()): Promise<void> {
  const { data: contact } = await db.from("contacts").select("id").eq("client_id", clientId).eq("phone", phone).maybeSingle();
  if (!contact) return;
  const { data: conv } = await db.from("conversations").select("id, handling").eq("client_id", clientId).eq("contact_id", contact.id).maybeSingle();
  if (!conv || conv.handling !== "human_active") return;
  const hours = await hoursFor(db, clientId);
  if (hours) await resumeOne(db, clientId, conv.id as string, hours, now);
}

/** Daily tidy-up, so the "Needs a person" list is cleared even for customers who have not written again. Sends nothing. */
export async function resumeAllQuiet(db: SupabaseClient, now = new Date(), limit = 300): Promise<number> {
  const { data, error } = await db.from("conversations").select("id, client_id").eq("handling", "human_active").order("updated_at", { ascending: true }).limit(limit);
  if (error) throw new Error(`auto resume failed: ${error.message}`);
  const hours = new Map<string, number>();
  let resumed = 0;
  for (const c of data ?? []) {
    const id = c.client_id as string;
    if (!hours.has(id)) hours.set(id, await hoursFor(db, id));
    try { if (await resumeOne(db, id, c.id as string, hours.get(id)!, now)) resumed++; }
    catch (e) { console.error("auto resume failed", e instanceof Error ? e.message : e); }
  }
  return resumed;
}
