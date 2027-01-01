"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { noteSchema } from "../../../lib/notes";
import { parseIds } from "../../../lib/bulk";
import { requireClient } from "../../../lib/auth/session";
import { leadDetailsSchema, leadFormSchema, parseRequirementLines } from "../../../lib/leads";
import { supabaseAdmin } from "../../../lib/supabase-admin";

// Same security model as the other dashboard actions: requireClient() gives the clientId, the write uses the
// service role, and the row is only matched together with that client_id.
export async function updateLead(formData: FormData) {
  const { clientId } = await requireClient();
  const parsed = leadFormSchema.safeParse({
    id: formData.get("id"), status: formData.get("status"),
    follow_up_at: String(formData.get("follow_up_at") ?? ""), notes: String(formData.get("notes") ?? "").replace(/\u0000/g, "").trim(),
  });
  if (!parsed.success) return redirect("/dashboard/leads?notice=invalid");
  const v = parsed.data;
  const { data } = await supabaseAdmin().from("leads")
    .update({ status: v.status, follow_up_at: v.follow_up_at || null, internal_notes: v.notes || null, updated_at: new Date().toISOString() })
    .eq("id", v.id).eq("client_id", clientId).select("id, contact_id");
  if (!data?.length) return redirect("/dashboard/leads?notice=not_found");
  if (v.status === "won") await markCustomer(clientId, data[0].contact_id);
  revalidatePath("/dashboard/leads");
  revalidatePath("/dashboard"); // the Overview counts change too
  revalidatePath(`/dashboard/leads/${v.id}`);
  return redirect(`/dashboard/leads/${v.id}?notice=lead_saved`);
}

/** A won lead makes the person a customer. Moving the lead back later leaves the contact as it is (the owner can edit it). */
async function markCustomer(clientId: string, contactId: string | null) {
  if (!contactId) return;
  await supabaseAdmin().from("contacts").update({ status: "customer" }).eq("id", contactId).eq("client_id", clientId);
  revalidatePath("/dashboard/contacts");
}

// Everything about a lead in one save: status, follow-up date, the customer's name, the service, description, budget, timeline,
// the requirement list and your private notes. Same security model: the clientId comes from the session and every write is matched on it.
export async function updateLeadDetails(formData: FormData) {
  const { clientId } = await requireClient();
  const parsed = leadDetailsSchema.safeParse({
    id: formData.get("id"), status: formData.get("status"), follow_up_at: String(formData.get("follow_up_at") ?? ""), notes: String(formData.get("notes") ?? ""),
    customer_name: String(formData.get("customer_name") ?? ""), project_type: String(formData.get("project_type") ?? ""),
    description: String(formData.get("description") ?? ""), budget: String(formData.get("budget") ?? ""), timeline: String(formData.get("timeline") ?? ""),
    requirements: String(formData.get("requirements") ?? ""),
  });
  if (!parsed.success) {
    const id = String(formData.get("id") ?? "");
    return redirect(/^[0-9a-f-]{36}$/i.test(id) ? `/dashboard/leads/${id}?notice=invalid` : "/dashboard/leads?notice=invalid");
  }
  const v = parsed.data;
  const db = supabaseAdmin();
  const { data } = await db.from("leads")
    .update({
      status: v.status, follow_up_at: v.follow_up_at || null, ...(formData.has("notes") ? { internal_notes: v.notes || null } : {}), // notes now live in Activities
      customer_name: v.customer_name || null, project_type: v.project_type, description: v.description, budget: v.budget || null, timeline: v.timeline || null, updated_at: new Date().toISOString(),
    })
    .eq("id", v.id).eq("client_id", clientId).select("id, contact_id");
  if (!data?.length) return redirect("/dashboard/leads?notice=not_found");
  if (v.status === "won") await markCustomer(clientId, data[0].contact_id);
  // Replace the requirement list (delete, then insert), always scoped to this business and this lead.
  await db.from("lead_requirements").delete().eq("lead_id", v.id).eq("client_id", clientId);
  const reqs = parseRequirementLines(v.requirements);
  if (reqs.length) await db.from("lead_requirements").insert(reqs.map((r) => ({ client_id: clientId, lead_id: v.id, requirement_key: r.key, requirement_value: r.value })));
  revalidatePath("/dashboard"); // the Overview counts change too
  revalidatePath("/dashboard/leads");
  revalidatePath(`/dashboard/leads/${v.id}`);
  return redirect(`/dashboard/leads/${v.id}?notice=lead_saved`);
}

// Permanent delete of one lead (its requirements and notes go with it). The contact and the conversation are not touched.
export async function deleteLead(formData: FormData) {
  const { clientId } = await requireClient();
  const id = z.string().uuid().safeParse(formData.get("id"));
  if (!id.success) return redirect("/dashboard/leads?notice=invalid");
  await supabaseAdmin().from("leads").delete().eq("id", id.data).eq("client_id", clientId);
  revalidatePath("/dashboard/leads");
  revalidatePath("/dashboard"); // the Overview counts change too
  redirect("/dashboard/leads?notice=record_deleted");
}

// Delete several leads at once (the ones ticked in the list). Only this business's rows can match.
export async function bulkDeleteLeads(formData: FormData) {
  const { clientId } = await requireClient();
  const ids = parseIds(formData.getAll("ids"));
  if (ids.length === 0) return redirect("/dashboard/leads?notice=invalid");
  await supabaseAdmin().from("leads").delete().in("id", ids).eq("client_id", clientId);
  revalidatePath("/dashboard/leads");
  revalidatePath("/dashboard"); // the Overview counts change too
  redirect("/dashboard/leads?notice=record_deleted");
}

// A private note on a lead: any number of them, each kept with its author and time. Never sent to the customer.
export async function addLeadNote(formData: FormData) {
  const { clientId, user } = await requireClient();
  const parsed = noteSchema.safeParse({ id: formData.get("id"), body: String(formData.get("body") ?? "") });
  if (!parsed.success) {
    const id = String(formData.get("id") ?? "");
    return redirect(/^[0-9a-f-]{36}$/i.test(id) ? `/dashboard/leads/${id}?notice=note_empty` : "/dashboard/leads?notice=invalid");
  }
  const db = supabaseAdmin();
  const { data: lead } = await db.from("leads").select("id").eq("id", parsed.data.id).eq("client_id", clientId).maybeSingle();
  if (!lead) return redirect("/dashboard/leads?notice=not_found");
  const { error } = await db.from("lead_notes").insert({ client_id: clientId, lead_id: parsed.data.id, author_user_id: user.id, author_label: user.email ?? null, body: parsed.data.body });
  if (error) return redirect(`/dashboard/leads/${parsed.data.id}?notice=${error.code === "42P01" || error.code === "PGRST205" ? "notes_needs_update" : "invalid"}`);
  revalidatePath(`/dashboard/leads/${parsed.data.id}`);
  return redirect(`/dashboard/leads/${parsed.data.id}?notice=note_added`);
}
