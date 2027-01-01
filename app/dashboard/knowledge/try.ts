"use server";

import { aiConfig } from "../../../lib/ai/config";
import { generateReply } from "../../../lib/ai/generate-reply";
import { buildSystemPrompt, wrapCustomerMessages } from "../../../lib/ai/prompt";
import { keyProblem, type AiMode, type KeyProvider, type KeyStatus } from "../../../lib/ai-keys";
import { requireClient } from "../../../lib/auth/session";
import { requirePaidAccess } from "../../../lib/billing/gate";
import { decryptSecret } from "../../../lib/crypto";
import { env } from "../../../lib/env";
import { retrieveKnowledge } from "../../../lib/kb/retrieve";
import { makeLimiter } from "../../../lib/rate-limit";
import { supabaseAdmin } from "../../../lib/supabase-admin";
import { todayInZone } from "../../../lib/workflow";
import { parseWorkflowSettings } from "../../../lib/workflow-settings";

const limiter = makeLimiter(20, 10 * 60 * 1000);

export type TryState = { question?: string; reply?: string; answered?: boolean; error?: string };

// Asks the assistant a question the way a new customer would. Nothing is sent on WhatsApp and nothing is saved.
export async function askAssistant(_: TryState, formData: FormData): Promise<TryState> {
  const { clientId } = await requireClient();
  await requirePaidAccess(clientId); // it uses the AI, like a real reply
  const question = String(formData.get("question") ?? "").trim().slice(0, 500);
  if (!question) return { error: "Type a question first." };
  if (!limiter.allow(clientId)) return { question, error: "Too many test questions. Try again in a few minutes." };

  const db = supabaseAdmin();
  const { data: c } = await db.from("clients")
    .select("name, ai_provider, ai_mode, ai_key_status, business_info, business_hours, booking_link, kb_text, workflow_settings").eq("id", clientId).single();
  if (!c) return { question, error: "Something went wrong. Please try again." };

  const provider = c.ai_provider as KeyProvider;
  let config = aiConfig();
  if ((c.ai_mode as AiMode) === "byok") {
    const { data: sec } = await db.from("client_secrets").select("ai_api_key_enc").eq("client_id", clientId).maybeSingle();
    let key: string | undefined;
    try { if (sec?.ai_api_key_enc) key = decryptSecret(sec.ai_api_key_enc, env().ENCRYPTION_KEY); } catch { /* treated as missing */ }
    if (keyProblem("byok", Boolean(key), c.ai_key_status as KeyStatus)) return { question, error: "Add a working AI key in Settings first." };
    config = { ...config, geminiApiKey: provider === "gemini" ? key : undefined, openaiApiKey: provider === "openai" ? key : undefined };
  }

  try {
    const workflow = parseWorkflowSettings(c.workflow_settings);
    const retrieved = await retrieveKnowledge(clientId, question);
    const { result } = await generateReply({
      provider, config,
      system: buildSystemPrompt(
        { name: c.name, businessInfo: c.business_info, businessHours: c.business_hours, bookingLink: c.booking_link, kbText: c.kb_text, workflow },
        retrieved,
        { today: todayInZone(new Date(), workflow.appointments.timezone), flowState: null, open: { appointments: [], tickets: 0, leads: 0 } },
      ),
      history: [],
      userTurn: wrapCustomerMessages([question]),
      retry: { delaysMs: [] },
    });
    return { question, reply: result.reply, answered: result.answered };
  } catch (e) {
    console.error("test question failed", e instanceof Error ? e.message.slice(0, 200) : "unknown");
    return { question, error: "The AI provider did not answer. Check your AI key in Settings and try again." };
  }
}
