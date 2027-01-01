import { decryptSecret } from "../crypto";
import { env } from "../env";
import { supabaseAdmin } from "../supabase-admin";

/** The connected number as people write it, asked from Meta. Null if it cannot be read; the page then just omits it. */
export async function displayNumber(clientId: string, phoneNumberId: string): Promise<string | null> {
  try {
    const { data } = await supabaseAdmin().from("client_secrets").select("wa_access_token_enc").eq("client_id", clientId).maybeSingle();
    if (!data?.wa_access_token_enc) return null;
    const res = await fetch(`https://graph.facebook.com/${env().GRAPH_API_VERSION}/${encodeURIComponent(phoneNumberId)}?fields=display_phone_number`, {
      headers: { Authorization: `Bearer ${decryptSecret(data.wa_access_token_enc, env().ENCRYPTION_KEY)}` }, signal: AbortSignal.timeout(5000), cache: "no-store",
    });
    const body = (await res.json()) as { display_phone_number?: unknown };
    return res.ok && typeof body.display_phone_number === "string" ? body.display_phone_number : null;
  } catch {
    return null; // never log the request: it carries the token
  }
}
