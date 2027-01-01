"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { parseIds } from "../../lib/bulk";
import { noteSchema } from "../../lib/notes";
import { clearSessionCookies, requireClient } from "../../lib/auth/session";
import { requirePaidAccess } from "../../lib/billing/gate";
import { conversationActions, conversationStateOf, type OpenHandoff } from "../../lib/conversation-state";
import { deleteContactData } from "../../lib/privacy";
import { runBatches } from "../../lib/batch";
import { requeueUnanswered } from "../../lib/resume-requeue";
import { supabaseAdmin } from "../../lib/supabase-admin";
import { supabaseBatchDeps } from "../../lib/supabase-batch";
import { sendClientText } from "../../lib/supabase-deps";
import { withRepliesOff } from "../../lib/auto-reply";
import { doneSteps, GO_LIVE_KEY } from "../../lib/go-live";
import { appendAnswer, BACKUP_TITLE, MAX_INFO_CHARS, normaliseInfo } from "../../lib/business-info";
import { currentInfo } from "../../lib/business-info-store";
import { ExtractError, extractText, MAX_UPLOAD_BYTES } from "../../lib/kb/extract";
import { isWithinWindow } from "../../lib/whatsapp/window";

// SECURITY MODEL: every action starts with requireClient(), which verifies the
// session and derives clientId from the owner's membership. Writes use the
// service role (RLS is bypassed), so EVERY query below filters by that clientId.
// Row ids from forms are only ever matched together with client_id.

const uuid = z.string().uuid();
const flash = (path: string, notice: string): never => redirect(`${path}?notice=${notice}`);

export async function logout() {
  await clearSessionCookies();
  redirect("/login");
}

// ----------------------------------------------------------- conversations
// Takeover, resume and sending go through atomic SQL functions (migration 0026): the person is the signed-in user, never a form value.
const refresh = (id: string) => {
  revalidatePath(`/dashboard/conversations/${id}`);
  revalidatePath("/dashboard/conversations");
  revalidatePath("/dashboard/handoff");
  revalidatePath("/dashboard"); // the Overview counts change too
};
const rpcRow = <T,>(data: unknown): T | null => ((Array.isArray(data) ? data[0] : data) as T | null) ?? null;

export async function takeOver(formData: FormData) {
  const { clientId, user } = await requireClient();
  const id = uuid.parse(formData.get("id"));
  const { data, error } = await supabaseAdmin().rpc("take_over_conversation", {
    p_client_id: clientId, p_conversation_id: id, p_user_id: user.id, p_label: user.email ?? null,
  });
  const row = rpcRow<{ out_taken: boolean }>(data);
  refresh(id);
  if (error) return flash(`/dashboard/conversations/${id}`, error.message.includes("take_over_conversation") ? "handoff_needs_update" : "not_found");
  if (row && !row.out_taken) return flash(`/dashboard/conversations/${id}`, "assigned_other");
}

// "Resume AI": ends the human assignment and resolves the handoff. Only the person who has it can do this.
export async function handBack(formData: FormData) {
  const { clientId, user } = await requireClient();
  const id = uuid.parse(formData.get("id"));
  const { data, error } = await supabaseAdmin().rpc("resume_ai", {
    p_client_id: clientId, p_conversation_id: id, p_user_id: user.id, p_label: user.email ?? null,
  });
  const row = rpcRow<{ out_resumed: boolean }>(data);
  refresh(id);
  if (error) return flash(`/dashboard/conversations/${id}`, error.message.includes("resume_ai") ? "handoff_needs_update" : "not_found");
  if (row && !row.out_resumed) return flash(`/dashboard/conversations/${id}`, "assigned_other");
  // A customer message that arrived while a person was handling the chat is answered now, not lost.
  if (await requeueUnanswered(clientId, id)) after(() => runBatches([id], supabaseBatchDeps()));
}

export async function sendHumanMessage(formData: FormData) {
  const { clientId, user } = await requireClient();
  await requirePaidAccess(clientId); // paid feature: blocked while the subscription is inactive (see lib/billing/access.ts)
  const id = uuid.parse(formData.get("id"));
  const text = z.string().trim().min(1).max(1500).safeParse(formData.get("text"));
  const requestId = z.string().min(8).max(64).regex(/^[\w-]+$/).safeParse(formData.get("request_id"));
  const back = `/dashboard/conversations/${id}`;
  if (!text.success) return flash(back, "invalid");

  const db = supabaseAdmin();
  const [{ data: conv }, { data: open }] = await Promise.all([
    db.from("conversations").select("id, handling, contact_id, last_customer_message_at").eq("id", id).eq("client_id", clientId).maybeSingle(),
    db.from("handoff_requests").select("status, assigned_user_id").eq("conversation_id", id).eq("client_id", clientId).neq("status", "resolved").maybeSingle(),
  ]);
  if (!conv) return flash("/dashboard/conversations", "not_found");
  // Only the person who has the chat may reply: not while the assistant handles it, not for another agent's chat.
  const state = conversationStateOf(conv.handling, open as OpenHandoff, user.id);
  if (!conversationActions(state).canReply) return flash(back, state === "other" ? "assigned_other" : "take_over_first");

  // 24-hour window: block the send, keep a visible record, warn the owner.
  const last = conv.last_customer_message_at ? new Date(conv.last_customer_message_at) : null;
  const base = { client_id: clientId, conversation_id: id, direction: "outbound", sender: "human", type: "text", body: text.data };
  if (!isWithinWindow(last)) {
    await db.from("messages").insert({ ...base, status: "blocked", error: "outside_24h_window" });
    return flash(back, "window_closed");
  }

  // The row is saved FIRST with the request id: a double click or a retry of the same form hits the unique index and sends nothing.
  // The message is therefore never lost, and shows "sending" until WhatsApp answers.
  const { data: row, error: insErr } = await db.from("messages")
    .insert({ ...base, status: "sending", client_request_id: requestId.success ? requestId.data : null })
    .select("id").single();
  if (insErr) {
    if (insErr.code === "23505") { refresh(id); redirect(back); } // already sent by an earlier click of the same form
    if (/client_request_id/.test(insErr.message)) return flash(back, "handoff_needs_update");
    return flash(back, "send_failed");
  }

  const [{ data: client }, { data: contact }] = await Promise.all([
    db.from("clients").select("wa_phone_number_id").eq("id", clientId).single(),
    db.from("contacts").select("phone").eq("id", conv.contact_id).eq("client_id", clientId).single(),
  ]);
  try {
    const sent = await sendClientText(clientId, client!.wa_phone_number_id, contact!.phone, text.data);
    await db.from("messages").update({ status: "sent", wa_message_id: sent.waMessageId }).eq("id", row.id).eq("client_id", clientId);
  } catch (e) {
    console.error("human send failed", e instanceof Error ? e.message : e);
    await db.from("messages").update({ status: "failed", error: "send_failed" }).eq("id", row.id).eq("client_id", clientId);
    return flash(back, "send_failed");
  }
  refresh(id);
  redirect(back);
}

// ---------------------------------------------------------------- contacts
const contactSchema = z.object({
  name: z.string().trim().max(100),
  email: z.union([z.literal(""), z.string().trim().email().max(200)]),
  status: z.enum(["new", "lead", "customer", "lost"]),
  tags: z.string().max(400),
  notes: z.string().max(2000).optional(), // the page no longer shows a notes box: when it is not sent, the stored note is left alone
});

export async function updateContact(formData: FormData) {
  const { clientId } = await requireClient();
  const id = uuid.parse(formData.get("id"));
  const back = `/dashboard/contacts/${id}`;
  const parsed = contactSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return flash(back, "invalid");
  const v = parsed.data;
  const tags = [...new Set(v.tags.split(",").map((t) => t.trim()).filter(Boolean))].slice(0, 20).map((t) => t.slice(0, 30));
  await supabaseAdmin().from("contacts")
    .update({ name: v.name || null, email: v.email || null, status: v.status, tags, ...(v.notes !== undefined ? { notes: v.notes || null } : {}) })
    .eq("id", id).eq("client_id", clientId);
  flash(back, "saved");
}

/** "Don't reply to this person" on or off. Their messages still arrive; the assistant just stays silent. */
export async function setAutoReply(formData: FormData) {
  const { clientId } = await requireClient();
  const id = uuid.parse(formData.get("id"));
  const conversation = uuid.safeParse(formData.get("conversation"));
  const db = supabaseAdmin();
  const { data } = await db.from("contacts").select("tags").eq("id", id).eq("client_id", clientId).maybeSingle();
  if (!data) return flash("/dashboard/contacts", "not_found");
  const off = formData.get("off") === "yes";
  await db.from("contacts").update({ tags: withRepliesOff((data.tags as string[]) ?? [], off) }).eq("id", id).eq("client_id", clientId);
  flash(conversation.success ? `/dashboard/conversations/${conversation.data}` : `/dashboard/contacts/${id}`, off ? "replies_off" : "replies_on");
}

/** The owner says a "Before you go live" step is done. Kept on their own login. */
export async function markGoLiveStep(formData: FormData) {
  const { user } = await requireClient();
  const step = z.enum(["meta_payment", "paid_ai_key"]).parse(formData.get("step"));
  const done = [...new Set([...doneSteps(user.user_metadata), step])];
  await supabaseAdmin().auth.admin.updateUserById(user.id, { user_metadata: { ...user.user_metadata, [GO_LIVE_KEY]: done } });
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/settings");
}

// Suggestions are model guesses: only an explicit click here overwrites a value.
export async function resolveSuggestion(formData: FormData) {
  const { clientId } = await requireClient();
  const id = uuid.parse(formData.get("id"));
  const field = z.enum(["name", "email"]).parse(formData.get("field"));
  const accept = formData.get("accept") === "yes";
  const db = supabaseAdmin();
  const { data: c } = await db.from("contacts").select("suggested").eq("id", id).eq("client_id", clientId).maybeSingle();
  if (!c) return flash("/dashboard/contacts", "not_found");

  const suggested = { ...(c.suggested as Record<string, string>) };
  const value = suggested[field];
  delete suggested[field];
  const patch: Record<string, unknown> = { suggested };
  if (accept && value) {
    if (field === "email" && !z.string().email().safeParse(value).success) return flash(`/dashboard/contacts/${id}`, "invalid");
    patch[field] = value;
  }
  await db.from("contacts").update(patch).eq("id", id).eq("client_id", clientId);
  revalidatePath(`/dashboard/contacts/${id}`);
}

export async function deleteContact(formData: FormData) {
  const { clientId } = await requireClient();
  const id = uuid.parse(formData.get("id"));
  if (formData.get("confirm") !== "yes") return flash(`/dashboard/contacts/${id}`, "invalid");
  await deleteContactData(clientId, { contactId: id });
  revalidatePath("/dashboard"); // the Overview changes too
  flash("/dashboard/contacts", "deleted");
}

// Delete several contacts and their messages at once (the ones ticked in the list), each through the same erasure as the single delete.
export async function bulkDeleteContacts(formData: FormData) {
  const { clientId } = await requireClient();
  const ids = parseIds(formData.getAll("ids"));
  if (ids.length === 0) return flash("/dashboard/contacts", "invalid");
  for (const id of ids) await deleteContactData(clientId, { contactId: id });
  revalidatePath("/dashboard"); // the Overview changes too
  flash("/dashboard/contacts", "deleted");
}

// A private note on a contact: any number of them, each kept with its author and time.
export async function addContactNote(formData: FormData) {
  const { clientId, user } = await requireClient();
  const parsed = noteSchema.safeParse({ id: formData.get("id"), body: String(formData.get("body") ?? "") });
  if (!parsed.success) {
    const id = String(formData.get("id") ?? "");
    return flash(/^[0-9a-f-]{36}$/i.test(id) ? `/dashboard/contacts/${id}` : "/dashboard/contacts", /^[0-9a-f-]{36}$/i.test(id) ? "note_empty" : "invalid");
  }
  const db = supabaseAdmin();
  const { data: contact } = await db.from("contacts").select("id").eq("id", parsed.data.id).eq("client_id", clientId).maybeSingle();
  if (!contact) return flash("/dashboard/contacts", "not_found");
  const { error } = await db.from("contact_notes").insert({ client_id: clientId, contact_id: parsed.data.id, author_user_id: user.id, author_label: user.email ?? null, body: parsed.data.body });
  if (error) return flash(`/dashboard/contacts/${parsed.data.id}`, error.code === "42P01" || error.code === "PGRST205" ? "notes_needs_update" : "invalid");
  revalidatePath(`/dashboard/contacts/${parsed.data.id}`);
  flash(`/dashboard/contacts/${parsed.data.id}`, "note_added");
}

// ---------------------------------------------------------------- settings
const settingsSchema = z.object({
  name: z.string().trim().min(1).max(100),
});

export async function updateSettings(formData: FormData) {
  const { clientId } = await requireClient();
  const parsed = settingsSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return redirect("/dashboard/settings?tab=ai&notice=invalid");
  const v = parsed.data;
  await supabaseAdmin().from("clients").update({
    name: v.name }).eq("id", clientId);
  redirect("/dashboard/settings?tab=ai&notice=saved");
}

// --------------------------------------------------- about your business (one file)
const KB = "/dashboard/knowledge";
/** Marks that the information changed, so older assistant replies are not shown to the model. Never blocks the action: it is skipped until migration 0031 is applied. */
async function touchKnowledge(clientId: string) {
  try { await supabaseAdmin().from("clients").update({ kb_changed_at: new Date().toISOString() }).eq("id", clientId); } catch { /* optional */ }
}

// Step 1: upload a file. Creates a DRAFT only; the assistant uses nothing until the owner saves it (saveInfo).
export async function uploadInfo(formData: FormData) {
  const { clientId } = await requireClient();
  await requirePaidAccess(clientId); // paid feature: blocked while the subscription is inactive (see lib/billing/access.ts)
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return flash(KB, "invalid");
  if (file.size > MAX_UPLOAD_BYTES) return redirect(`${KB}?notice=extract_failed&why=too_large`);
  let out;
  try {
    out = extractText(file.name, Buffer.from(await file.arrayBuffer()));
  } catch (e) {
    return redirect(`${KB}?notice=extract_failed&why=${e instanceof ExtractError ? e.code : "unreadable"}`);
  }
  if (out.text.length > MAX_INFO_CHARS) return flash(KB, "info_too_long");
  const db = supabaseAdmin();
  await db.from("kb_documents").delete().eq("client_id", clientId).eq("status", "draft"); // only one file waits at a time
  const { data, error } = await db.from("kb_documents")
    .insert({ client_id: clientId, title: file.name.slice(0, 200), content: out.text, status: "draft", source: out.source, filename: file.name.slice(0, 200) })
    .select("id").single();
  if (error) throw new Error(`creating draft failed: ${error.message}`);
  redirect(`${KB}/review/${data.id}`);
}

// Step 2: the owner checked the text. It replaces what the assistant knew; the old information is kept as a backup.
export async function saveInfo(formData: FormData) {
  const { clientId } = await requireClient();
  await requirePaidAccess(clientId); // paid feature: blocked while the subscription is inactive (see lib/billing/access.ts)
  const id = uuid.parse(formData.get("id"));
  const text = normaliseInfo(String(formData.get("content") ?? ""));
  if (!text) return flash(`${KB}/review/${id}`, "invalid");
  if (text.length > MAX_INFO_CHARS) return flash(KB, "info_too_long");
  const db = supabaseAdmin();

  const previous = await currentInfo(clientId);
  if (previous) {
    await db.from("kb_documents").delete().eq("client_id", clientId).eq("status", "archived").eq("title", BACKUP_TITLE);
    const { error } = await db.from("kb_documents").insert({ client_id: clientId, title: BACKUP_TITLE, content: previous, status: "archived", source: "paste" });
    if (error) throw new Error(`keeping the previous information failed: ${error.message}`); // never overwrite without a copy
  }
  const { error } = await db.from("clients").update({ kb_text: text }).eq("id", clientId);
  if (error) throw new Error(`saving failed: ${error.message}`);
  // One source only: documents added before are no longer searched (kept, not deleted).
  await db.from("kb_documents").update({ status: "archived", updated_at: new Date().toISOString() }).eq("client_id", clientId).eq("status", "active");
  await db.from("kb_documents").delete().eq("client_id", clientId).eq("id", id).eq("status", "draft");
  await touchKnowledge(clientId);
  revalidatePath("/dashboard"); // the Overview changes too
  flash(KB, "info_saved");
}

export async function discardInfo(formData: FormData) {
  const { clientId } = await requireClient();
  const id = uuid.parse(formData.get("id"));
  await supabaseAdmin().from("kb_documents").delete().eq("id", id).eq("client_id", clientId).eq("status", "draft");
  redirect(KB);
}

/** An unanswered question: the owner types the answer and it is added to the information. */
export async function addAnswer(formData: FormData) {
  const { clientId } = await requireClient();
  await requirePaidAccess(clientId); // paid feature: blocked while the subscription is inactive (see lib/billing/access.ts)
  const id = uuid.parse(formData.get("id"));
  const answer = z.string().trim().min(1).max(1000).safeParse(formData.get("answer"));
  if (!answer.success) return flash(KB, "invalid");
  const db = supabaseAdmin();
  const [{ data: q }, { data: client }] = await Promise.all([
    db.from("unanswered_questions").select("question").eq("id", id).eq("client_id", clientId).maybeSingle(),
    db.from("clients").select("kb_text").eq("id", clientId).single(),
  ]);
  if (!q) return flash(KB, "not_found");
  const text = appendAnswer(client?.kb_text ?? null, q.question, answer.data);
  if (text.length > MAX_INFO_CHARS) return flash(KB, "info_too_long");
  const { error } = await db.from("clients").update({ kb_text: text }).eq("id", clientId);
  if (error) throw new Error(`saving the answer failed: ${error.message}`);
  await db.from("unanswered_questions").update({ status: "resolved" }).eq("id", id).eq("client_id", clientId);
  await touchKnowledge(clientId);
  revalidatePath("/dashboard");
  flash(KB, "answer_added");
}

export async function dismissQuestion(formData: FormData) {
  const { clientId } = await requireClient();
  const id = uuid.parse(formData.get("id"));
  await supabaseAdmin().from("unanswered_questions").update({ status: "dismissed" }).eq("id", id).eq("client_id", clientId);
  revalidatePath(KB);
}
