import { supabaseAdmin } from "./supabase-admin";

/** Everything the assistant currently knows: the saved text, plus any documents added before there was one file. */
export async function currentInfo(clientId: string): Promise<string> {
  const db = supabaseAdmin();
  const [{ data: client, error }, { data: docs, error: docsError }] = await Promise.all([
    db.from("clients").select("kb_text").eq("id", clientId).single(),
    db.from("kb_documents").select("title, content").eq("client_id", clientId).eq("status", "active").order("updated_at"),
  ]);
  if (error || docsError) throw new Error(`reading business information failed: ${(error ?? docsError)!.message}`);
  return [client?.kb_text?.trim(), ...(docs ?? []).map((d) => `# ${d.title}\n${d.content}`)].filter(Boolean).join("\n\n");
}
