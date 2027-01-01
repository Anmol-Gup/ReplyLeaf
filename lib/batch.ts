import { summaryOrFallback, SOURCE_LABELS, type HandoffSource } from "./handoff";
import {
  ACTION_FAILED_REPLY, ALREADY_SUBMITTED_REPLY, appointmentWindowIssue, decideAction, nextWorkflowState, REJECTED_SUBMIT_REPLY, validateAppointment,
  type AppointmentInput, type Decision, type LeadInput, type TicketInput, type WorkflowState,
} from "./workflow";
import { bookingMode, businessStatus, type WorkflowSettings } from "./workflow-settings";
import { ticketRef } from "./tickets";
import { classifyWhatsAppError, isBlockingProblem, type SendProblem } from "./whatsapp/errors";
import { WhatsAppApiError } from "./whatsapp/send";
import { isAuthFailure, keyProblem, type AiMode, type KeyStatus } from "./ai-keys";
import type { Access } from "./billing/access";
import { z } from "zod";
import { errorText } from "./inbound";
import type { OwnerEvent } from "./email/templates";
import type { PromptClient } from "./ai/prompt";
import type { ChatTurn, Provider } from "./ai/providers";
import type { GenerateReplyOutput, Usage } from "./ai/generate-reply";
import { InvalidModelOutputError, isRetryableProviderError } from "./ai/generate-reply";
import { redactSecrets, retryConfig } from "./ai/retry-config";
import type { ReplyResult } from "./ai/schema";
import { isWithinWindow } from "./whatsapp/window";

// Batch worker: turns the pending messages of one conversation into ONE reply.
// Flow: claim -> load -> (AI or canned reply) -> send -> save -> complete.
// All I/O goes through BatchDeps so the logic is unit-testable.

export const BATCH_WAIT_MS = 4500; // 4s batch window + a little slack for clock skew
export const MAX_LOOPS = 5; // safety bound on "more messages arrived while replying"
export const CUSTOMER_MESSAGES_PER_HOUR = 30; // per-customer rate limit
export const HANDOFF_AFTER_FAILED_ANSWERS = 2;

export const NON_TEXT_REPLY = "Sorry, I can only read text messages right now. Could you please type your message?";
// Shown when the AI is briefly unavailable. It is sent at most once per waiting message, and the reply follows when the AI is back.
export const FALLBACK_REPLY = "Thanks for your message! We're experiencing a temporary delay. Please give us a moment while we process your request. \u{1F60A}";
export const CAP_REPLY = "Thanks for your message! Our team will get back to you personally as soon as they can.";

export type BatchClient = PromptClient & {
  id: string;
  /** How the AI is paid for. In "byok" mode `apiKey` is the business's own (decrypted) key and the platform key is NEVER used. */
  ai: { mode: AiMode; apiKey: string | null; keyStatus: KeyStatus };
  /** The subscription state (from our database, kept in step with Stripe). When not allowed, no automation runs for this business. */
  billing: Access;
  workflow: WorkflowSettings;
  waPhoneNumberId: string;
  aiProvider: Provider;
  monthlyMessageCap: number;
};

export type PendingItem = { id: string; type: string; body: string | null };

export type BatchContext = {
  client: BatchClient;
  conversation: {
    id: string;
    handling: "bot" | "human_active";
    failedAnswerCount: number;
    lastCustomerMessageAt: Date | null;
    workflowState: WorkflowState | null;
  };
  /** What this customer already has open, so the assistant can acknowledge it. Counts and owner-written notes only. */
  open: { appointments: { status: "pending" | "reschedule_requested"; rescheduleNote: string | null }[]; tickets: number; leads: number };
  contact: { id: string; name: string | null; email?: string | null; noAutoReply?: boolean }; // email: one already on file (confirmed, or given in chat), so it is never asked for twice
  phone: string;
  pending: PendingItem[]; // oldest first
  history: ChatTurn[]; // earlier turns, customer turns already wrapped
  repliesThisMonth: number;
  recentInboundCount: number; // customer messages in the last hour
  /** Rescue state while the AI is unavailable: when the oldest waiting message arrived, and whether the "temporary delay" notice already went out for it. */
  retry?: { oldestPendingAt: Date | null; delayNoticeSent: boolean };
};

export type SaveReply = {
  clientId: string;
  conversationId: string;
  waMessageId: string | null;
  body: string;
  status: "sent" | "blocked";
  error?: string;
  usage?: Usage;
  provider?: Provider;
  model?: string;
};

export interface BatchDeps {
  claim(conversationId: string): Promise<boolean>;
  load(conversationId: string): Promise<BatchContext | null>;
  /** Keeps the pending rows, releases the lease and makes the batch due again after `delaySeconds` (the AI was unavailable). False if it could not. */
  deferBatch(conversationId: string, delaySeconds: number): Promise<boolean>;
  /** Removes handled pending rows and releases the lease. True if more messages arrived meanwhile. */
  complete(conversationId: string, pendingIds: string[]): Promise<boolean>;
  generate(ctx: BatchContext, customerLines: string[], hasUnreadableMedia: boolean): Promise<GenerateReplyOutput>;
  sendText(ctx: BatchContext, body: string): Promise<{ waMessageId: string }>;
  saveReply(rec: SaveReply): Promise<void>;
  createHandoff(clientId: string, conversationId: string, input: { source: HandoffSource; reason: string; summary: string }): Promise<{ created: boolean }>;
  updateConversation(clientId: string, conversationId: string, patch: { handling?: "human_active"; failedAnswerCount?: number; workflowState?: WorkflowState | null }): Promise<void>;
  /** Idempotent: an open request for this conversation already existing returns created=false. */
  saveAppointment(clientId: string, ctx: BatchContext, a: AppointmentInput): Promise<{ created: boolean }>;
  /** Idempotent: the same enquiry for this conversation returns created=false. */
  saveLead(clientId: string, ctx: BatchContext, l: LeadInput): Promise<{ created: boolean }>;
  /** Idempotent: the same open issue for this conversation returns created=false. */
  saveTicket(clientId: string, ctx: BatchContext, t: TicketInput): Promise<{ created: boolean; id?: string }>;
  /** An email the customer gave while booking or reporting a problem, kept ONLY to send them updates about it after WhatsApp's 24-hour window closes. */
  saveNotifyEmail(clientId: string, contactId: string, email: string): Promise<void>;
  /** A send was refused for a reason retrying cannot fix (billing, account, permission, policy): alert the admin and email the owner (at most once a day). */
  reportSendProblem(clientId: string, problem: SendProblem, detail: string): Promise<void>;
  recordFailedUsage(clientId: string, usage: Usage, provider: Provider, model: string): Promise<void>;
  raiseAlert(clientId: string | null, kind: string, detail: string, opts?: { oncePerMonth?: boolean }): Promise<void>;
  /** Fills empty contact fields; differing values go to contacts.suggested for the owner to confirm. */
  applyContactDetails(clientId: string, contactId: string, details: { name: string | null; email: string | null }): Promise<void>;
  /** True only for the call that flipped the contact from 'new' to 'lead'. */
  markLead(clientId: string, contactId: string): Promise<boolean>;
  notifyOwner(clientId: string, event: OwnerEvent): Promise<void>;
  /** The business's own AI key is missing or was refused. Optionally marks it invalid, and emails the owner at most once a day. */
  reportAiKeyProblem(clientId: string, problem: "missing" | "invalid", opts?: { markInvalid?: boolean }): Promise<void>;
  /** Records a question the assistant could not answer, so the owner can add it to the knowledge base. */
  logUnanswered(clientId: string, conversationId: string, question: string): Promise<void>;
  findDueBatches(limit: number): Promise<string[]>;
  sleep(ms: number): Promise<void>;
}

/** Process one conversation's pending messages. Safe to call from many places at once. */
export async function processConversationBatch(conversationId: string, deps: BatchDeps, now = () => new Date()): Promise<void> {
  for (let loop = 0; loop < MAX_LOOPS; loop++) {
    if (!(await deps.claim(conversationId))) return; // not due, or another worker owns it

    let ctx: BatchContext | null = null;
    let pendingIds: string[] = [];
    try {
      ctx = await deps.load(conversationId);
      if (ctx) {
        pendingIds = ctx.pending.map((p) => p.id);
        await handleBatch(ctx, deps, now());
        // A message that had been waiting through an AI outage has now been handled: leave a trace for monitoring (no secrets, no text).
        if (ctx.retry?.delayNoticeSent && ctx.conversation.handling === "bot") {
          console.info("ai recovered after a delay", { clientId: ctx.client.id, conversationId: ctx.conversation.id, waitedSeconds: ctx.retry.oldestPendingAt ? Math.round((now().getTime() - ctx.retry.oldestPendingAt.getTime()) / 1000) : null });
        }
      }
    } catch (e) {
      // The AI was briefly unavailable: the customer's message stays queued and is tried again shortly, so nothing is released here.
      if (await handleFailure(e, ctx, deps, now())) return;
    }

    // Release even after a failure: the customer already got the fallback, and
    // keeping the rows would make every sweep retry (and re-fail) forever.
    const more = await deps.complete(conversationId, pendingIds);
    if (!more) return;
    await deps.sleep(BATCH_WAIT_MS); // new messages arrived while we were replying
  }
}

/**
 * A customer wrote while their chat is with a person: the assistant stays silent, EXCEPT when the business is closed and the customer asks
 * for a person again. Then the reply is the assistant's own (it knows the closed hours and shares the contact details from the knowledge).
 * Normal questions get no reply here, and nothing about the handoff changes. Never throws.
 */
export async function notifyClosedWhilePaused(conversationId: string, text: string, deps: BatchDeps, now = new Date()): Promise<void> {
  try {
    const ctx = await deps.load(conversationId);
    if (!ctx || ctx.conversation.handling !== "human_active" || !ctx.client.billing.allowed || ctx.contact.noAutoReply) return;
    if (businessStatus(now, ctx.client.workflow)?.open !== false) return; // open (or hours unknown): a person will answer
    const gen = await deps.generate(ctx, [text], false);
    if (gen.result.intent !== "human_needed" || !gen.result.reply.trim()) return;
    await sendGuarded(ctx, deps, now, gen.result.reply, { usage: gen.usage, provider: gen.provider, model: gen.model });
  } catch (e) {
    console.error("closed reply while paused failed", errorText(e));
  }
}

/** Find overdue batches (stranded by a crashed worker) and process them. */
export async function sweepDueBatches(deps: BatchDeps, limit = 5): Promise<number> {
  const ids = await deps.findDueBatches(limit);
  for (const id of ids) {
    try {
      await processConversationBatch(id, deps);
    } catch (e) {
      console.error("sweep: batch failed", errorText(e));
    }
  }
  return ids.length;
}

/** What the webhook runs in after(): wait out the batch window, process, then sweep. */
export async function runBatches(conversationIds: string[], deps: BatchDeps): Promise<void> {
  await Promise.all(
    conversationIds.map(async (id) => {
      try {
        await deps.sleep(BATCH_WAIT_MS);
        await processConversationBatch(id, deps);
      } catch (e) {
        console.error("batch failed", errorText(e));
      }
    }),
  );
  try {
    await sweepDueBatches(deps);
  } catch (e) {
    console.error("sweep failed", errorText(e));
  }
}

async function handleBatch(ctx: BatchContext, deps: BatchDeps, now: Date): Promise<void> {
  const { client, conversation } = ctx;
  if (conversation.handling === "human_active") return; // a person took over meanwhile
  if (ctx.pending.length === 0) return;
  if (ctx.contact.noAutoReply) return; // the owner switched replies off for this person: no AI call, nothing sent

  // Subscription inactive (no plan, payment overdue past the grace period, or ended): NO automation for this business.
  // No AI call, no reply, no leads, appointments or tickets. The message itself is already stored, so the owner can
  // read it, and it is not replayed later (the batch is completed), so nothing is answered twice after payment recovers.
  if (!client.billing.allowed) {
    console.warn("batch skipped: subscription inactive", { clientId: client.id, reason: client.billing.reason });
    return;
  }

  // Per-customer rate limit: past it, stop spending money. Nothing is sent.
  if (ctx.recentInboundCount > CUSTOMER_MESSAGES_PER_HOUR) {
    console.warn("rate limit hit", { clientId: client.id, conversationId: conversation.id });
    return;
  }

  const lines = ctx.pending.filter((p) => p.body).map((p) => p.body as string);
  const hasMedia = ctx.pending.some((p) => p.type !== "text");

  // Only media (voice, images): ask for text, no AI call needed.
  if (lines.length === 0) {
    await sendGuarded(ctx, deps, now, NON_TEXT_REPLY);
    return;
  }

  // Bring-your-own-key: with no usable key the assistant is off for this business (the platform's key is never borrowed).
  const problem = keyProblem(client.ai.mode, Boolean(client.ai.apiKey), client.ai.keyStatus);
  if (problem) {
    await aiUnavailable(ctx, deps, now, problem, lines.join(" / "));
    return;
  }

  // Monthly usage cap: checked BEFORE the model call. It protects the platform's AI bill, so it only applies when the
  // platform pays (a business using its own key is billed by its provider).
  if (client.ai.mode === "platform" && ctx.repliesThisMonth >= client.monthlyMessageCap) {
    await deps.raiseAlert(client.id, "monthly_cap_reached", `Cap of ${client.monthlyMessageCap} replies reached`, { oncePerMonth: true });
    await sendGuarded(ctx, deps, now, CAP_REPLY);
    return;
  }

  const gen = await deps.generate(ctx, lines, hasMedia);

  // An advert or forward gets no reply. It stays unread in Chats. Never in the middle of a request the customer is making.
  if (gen.result.intent === "promotion" && gen.result.action.type === "none" && !conversation.workflowState) {
    console.info("no reply: looks like a promotion", { clientId: client.id, conversationId: conversation.id });
    await safely(deps, client.id, "usage", () => deps.recordFailedUsage(client.id, gen.usage, gen.provider, gen.model)); // tokens were spent
    return;
  }

  // The model only PROPOSES an action. Decide here, BEFORE the customer is told anything, and save first:
  // "your request has been submitted" is only sent when it really was.
  const mode = bookingMode(client.bookingLink, client.workflow);
  const dctx = { prev: conversation.workflowState, result: gen.result, mode, settings: client.workflow, contactName: ctx.contact.name, now };
  let decision: Decision = decideAction(dctx);
  let replyText = gen.result.reply;
  let created = false;
  let failedSource: HandoffSource | null = null;
  if (decision.kind === "rejected") {
    console.warn("workflow action rejected", { clientId: client.id, flow: decision.flow, reason: decision.reason });
    // A request that does not fit the working days, hours or notice gets a specific answer; anything else asks for confirmation.
    replyText = decision.customerMessage ?? REJECTED_SUBMIT_REPLY;
  } else if (decision.kind === "appointment" || decision.kind === "lead" || decision.kind === "ticket") {
    try {
      const saved = decision.kind === "appointment" ? await deps.saveAppointment(client.id, ctx, decision.value)
        : decision.kind === "ticket" ? await deps.saveTicket(client.id, ctx, decision.value)
        : await deps.saveLead(client.id, ctx, decision.value);
      created = saved.created;
      const savedId = (saved as { id?: string }).id;
      const ref = decision.kind === "ticket" && savedId ? ticketRef(savedId) : null;
      // The same request was already open (a repeat, or a retried delivery): say so instead of "submitted".
      if (!created) replyText = ref ? `${ALREADY_SUBMITTED_REPLY} (Ticket ${ref})` : ALREADY_SUBMITTED_REPLY;
      else if (ref) {
        // The ticket number comes from our database, never from the model. The response time is only what the owner configured.
        const rt = (client.workflow.support.responseTime || client.workflow.handoff.responseTime).trim();
        if (!replyText.includes(ref)) replyText += `\n\nYour ticket reference is ${ref}.`;
        if (rt && !replyText.toLowerCase().includes(rt.toLowerCase())) replyText += ` Expected response time: ${rt}.`;
      }
    } catch (e) {
      console.error("saving workflow request failed", errorText(e));
      try { await deps.raiseAlert(client.id, "workflow_save_failed", `${decision.kind}: ${errorText(e)}`); } catch { /* never throws here */ }
      replyText = ACTION_FAILED_REPLY;
      failedSource = "action_failed";
      decision = { kind: "none" };
    }
  }
  // The model showed a summary for a time the business cannot take: do not let the customer confirm it. Say why instead.
  if (decision.kind === "none" && mode === "collect" && gen.result.workflow.flow === "appointment" && gen.result.workflow.stage === "awaiting_confirmation") {
    const v = validateAppointment(gen.result.appointment, ctx.contact.name, now, client.workflow.appointments.timezone);
    const issue = v.ok ? appointmentWindowIssue(v.value, client.workflow.appointments, now) : null;
    if (issue) replyText = issue;
  }
  await sendGuarded(ctx, deps, now, replyText, { usage: gen.usage, provider: gen.provider, model: gen.model });

  // The customer has their reply. Everything below is bookkeeping: a failure
  // here is alerted but must NOT trigger the "something went wrong" fallback.
  await afterReply(ctx, deps, gen.result, lines, { decision, created, failedSource, mode, now });
}

type AfterInfo = { decision: Decision; created: boolean; failedSource: HandoffSource | null; mode: ReturnType<typeof bookingMode>; now: Date };

async function afterReply(ctx: BatchContext, deps: BatchDeps, result: ReplyResult, lines: string[], info: AfterInfo): Promise<void> {
  const { client, conversation, contact } = ctx;
  const { decision, created, failedSource, mode, now } = info;
  const lastMessage = lines.join(" / ");

  // CRM: model-extracted details are guesses; validate, then store as suggestions.
  const details = cleanContactDetails(result.contact);
  const name = details.name ?? (decision.kind === "appointment" ? decision.value.customerName : null);
  if (name || details.email) {
    await safely(deps, client.id, "crm", () => deps.applyContactDetails(client.id, contact.id, { name, email: details.email }));
  }

  // The customer typed an email while booking, enquiring or reporting a problem: keep it for that request (the owner reads it on the
  // lead, appointment or ticket page; tickets can also use it to tell the customer after the 24-hour window).
  const inRequestFlow = decision.kind !== "none" && decision.kind !== "rejected" || result.workflow.flow !== null;
  if (inRequestFlow && details.email) {
    await safely(deps, client.id, "notify_email", () => deps.saveNotifyEmail(client.id, contact.id, details.email as string));
  }

  // Questions we could not answer go to a list the owner can turn into knowledge.
  // (Handoff requests and workflow steps are not knowledge gaps.)
  const bookingNeedsPerson = result.intent === "appointment_request" && mode === "handoff";
  if (!result.answered && result.intent !== "human_needed" && !bookingNeedsPerson && !result.workflow.flow) {
    await safely(deps, client.id, "unanswered", () => deps.logUnanswered(client.id, conversation.id, lastMessage.slice(0, 500)));
  }

  // A contact becomes a lead only on real interest: a confirmed enquiry or appointment request, or asking for an appointment.
  // A plain message (a friend, a promotion) leaves them "new". The enquiry and appointment emails below tell the owner.
  if ((created && (decision.kind === "lead" || decision.kind === "appointment")) || result.intent === "appointment_request") {
    await safely(deps, client.id, "lead", async () => { await deps.markLead(client.id, contact.id); });
  }

  // A saved request: the owner is told once (created=false means it already existed, e.g. a retried webhook).
  if (created && decision.kind === "appointment") {
    const v = decision.value;
    await safely(deps, client.id, "appointment_email", () => deps.notifyOwner(client.id, {
      type: "appointment_request", contactName: v.customerName, phone: ctx.phone, purpose: v.purpose,
      preferredDate: v.preferredDate, preferredTime: v.preferredTime, appointmentType: v.appointmentType, notes: v.notes,
    }));
  }
  if (created && decision.kind === "ticket") {
    const v = decision.value;
    await safely(deps, client.id, "ticket_email", () => deps.notifyOwner(client.id, {
      type: "ticket_created", contactName: v.customerName ?? contact.name, phone: ctx.phone, subject: v.subject,
      category: v.category, referenceInfo: v.referenceInfo, priority: v.priority, summary: v.summary,
    }));
  }
  if (created && decision.kind === "lead") {
    const v = decision.value;
    await safely(deps, client.id, "lead_email", () => deps.notifyOwner(client.id, {
      type: "lead_created", contactName: v.customerName ?? contact.name, phone: ctx.phone, projectType: v.projectType,
      budget: v.budget, timeline: v.timeline, summary: v.summary, status: v.status,
    }));
  }

  // Handoff rules: customer asked for a person / is upset (model intent), a booking that needs a person,
  // two failed answers in a row, or a request that could not be saved. Switched off per business in Settings.
  const handoffOn = client.workflow.handoff.enabled;
  const askedForHuman = result.intent === "human_needed";
  const failed = result.answered || bookingNeedsPerson || result.workflow.flow || !handoffOn ? 0 : conversation.failedAnswerCount + 1;
  const handoff = failedSource !== null || (handoffOn && (askedForHuman || bookingNeedsPerson || failed >= HANDOFF_AFTER_FAILED_ANSWERS));
  const source: HandoffSource = failedSource ?? (askedForHuman ? "customer_request" : bookingNeedsPerson ? "booking_without_link" : "failed_answers");

  // 1) The silence switch (it is what stops the assistant) and the workflow state, then 2) the record and the email.
  // A chat handed to a person drops any half-finished collection (it would be stale when the assistant resumes).
  const nextState = failedSource || handoff ? null : nextWorkflowState({ prev: conversation.workflowState, result, decision, mode, settings: client.workflow, contactName: contact.name, now });
  const stateChanged = JSON.stringify(nextState) !== JSON.stringify(conversation.workflowState);
  await safely(deps, client.id, "conversation", () => deps.updateConversation(client.id, conversation.id, {
    failedAnswerCount: failed,
    ...(handoff ? { handling: "human_active" as const } : {}),
    ...(stateChanged ? { workflowState: nextState } : {}),
  }));
  if (handoff) {
    await safely(deps, client.id, "handoff", async () => {
      const summary = summaryOrFallback(result.summary, lastMessage);
      // Idempotent: a retried webhook finds the open request and gets created=false, so no second email.
      const { created: opened } = await deps.createHandoff(client.id, conversation.id, { source, reason: SOURCE_LABELS[source], summary });
      if (opened) {
        await deps.notifyOwner(client.id, { type: "needs_human", conversationId: conversation.id, contactName: contact.name, phone: ctx.phone, lastMessage, reason: source, summary });
      }
    });
  }
}

const emailSchema = z.string().email().max(200);

/** Trim, drop junk like "n/a", and require a real email address before anything is stored. */
export function cleanContactDetails(c: ReplyResult["contact"]): { name: string | null; email: string | null } {
  const name = c.name?.trim();
  const email = emailSchema.safeParse(c.email?.trim());
  return {
    name: name && name.length >= 2 && !/^(n\/a|none|unknown|null)$/i.test(name) ? name : null,
    email: email.success ? email.data : null,
  };
}

// Runs a bookkeeping step; on failure logs and alerts instead of throwing.
async function safely(deps: BatchDeps, clientId: string, step: string, fn: () => Promise<unknown>): Promise<void> {
  try {
    await fn();
  } catch (e) {
    console.error(`post-reply step failed: ${step}`, errorText(e));
    try {
      await deps.raiseAlert(clientId, "post_reply_step_failed", `${step}: ${errorText(e)}`);
    } catch {
      /* alerting must never throw here */
    }
  }
}

// Every outbound free-form message goes through here: 24h window check first.
async function sendGuarded(
  ctx: BatchContext, deps: BatchDeps, now: Date, body: string,
  extra: Pick<SaveReply, "usage" | "provider" | "model"> = {},
): Promise<void> {
  const base = { clientId: ctx.client.id, conversationId: ctx.conversation.id, body, ...extra };
  if (!isWithinWindow(ctx.conversation.lastCustomerMessageAt, now)) {
    await deps.saveReply({ ...base, waMessageId: null, status: "blocked", error: "outside_24h_window" });
    return;
  }
  const sent = await deps.sendText(ctx, body);
  await deps.saveReply({ ...base, waMessageId: sent.waMessageId, status: "sent" });
}

// Any failure: alert the admin and, only when it is safe, send a fallback.
/** The business's own AI key is missing or bad: tell the customer the team will reply, put the chat in Human handoff
 *  (so nothing is lost and the owner sees it), and email the owner once a day. */
async function aiUnavailable(ctx: BatchContext, deps: BatchDeps, now: Date, problem: "missing" | "invalid", lastMessage: string, markInvalid = false): Promise<void> {
  const { client, conversation } = ctx;
  await safely(deps, client.id, "ai_key", () => deps.reportAiKeyProblem(client.id, problem, { markInvalid }));
  await sendGuarded(ctx, deps, now, CAP_REPLY);
  await safely(deps, client.id, "conversation", () => deps.updateConversation(client.id, conversation.id, { handling: "human_active" }));
  await safely(deps, client.id, "handoff", () => deps.createHandoff(client.id, conversation.id, {
    source: "ai_unavailable", reason: SOURCE_LABELS.ai_unavailable, summary: summaryOrFallback(null, lastMessage),
  }));
}

/** Returns true when the batch was put back for a later retry (the caller must not release it). */
async function handleFailure(e: unknown, ctx: BatchContext | null, deps: BatchDeps, now: Date): Promise<boolean> {
  const detail = redactSecrets(errorText(e)); // never a key in a log, alert or email
  console.error("batch processing failed", detail);
  // WhatsApp refused to send for a reason that retrying cannot fix (payment, account, permission, policy). Record exactly what
  // Meta said, tell the owner (once a day), keep the customer's message and chat as they are, and do NOT send a fallback:
  // it would be refused the same way. Nothing is recorded as sent, so nothing is reported as delivered.
  if (e instanceof WhatsAppApiError && ctx) {
    const problem = classifyWhatsAppError(e.code, e.message);
    if (isBlockingProblem(problem)) {
      try {
        await deps.raiseAlert(ctx.client.id, `whatsapp_${problem}`, `code=${e.code ?? "none"} http=${e.status} ${detail}`.slice(0, 500));
        await deps.reportSendProblem(ctx.client.id, problem, detail);
      } catch (alertErr) {
        console.error("could not record a WhatsApp send problem", errorText(alertErr));
      }
      return false;
    }
  }
  // Their own key was refused by the provider: that is not a platform fault. Mark it, tell the owner, hand the chat over.
  if (ctx && ctx.client.ai.mode === "byok" && isAuthFailure(e) && ctx.conversation.handling === "bot") {
    try {
      const lines = ctx.pending.filter((p) => p.body).map((p) => p.body as string);
      await aiUnavailable(ctx, deps, now, "invalid", lines.join(" / "), true);
    } catch (err) {
      console.error("could not handle a refused AI credential", errorText(err));
    }
    return false;
  }

  // The AI itself failed. A brief outage (overloaded, rate limited) is waited out: say "temporary delay" ONCE, keep the customer's
  // message queued and try again about a minute later, for up to the rescue window. The reply goes out when the AI is back.
  const outage = !(e instanceof WhatsAppApiError) && isRetryableProviderError(e); // a WhatsApp send error that mentions "500" is not an AI outage
  const aiProblem = outage || e instanceof InvalidModelOutputError;
  const alreadyTold = ctx?.retry?.delayNoticeSent === true;
  if (ctx && outage && ctx.conversation.handling === "bot") {
    const cfg = retryConfig();
    const waitedMs = ctx.retry?.oldestPendingAt ? now.getTime() - ctx.retry.oldestPendingAt.getTime() : 0;
    if (isWithinWindow(ctx.conversation.lastCustomerMessageAt, now) && waitedMs < cfg.rescueWindowMs) {
      if (!alreadyTold) {
        try { await sendGuarded(ctx, deps, now, FALLBACK_REPLY); } catch (sendErr) { console.error("delay notice failed", errorText(sendErr)); }
      }
      try {
        if (await deps.deferBatch(ctx.conversation.id, cfg.rescueDelaySeconds)) {
          console.warn("ai provider unavailable, will retry", { clientId: ctx.client.id, conversationId: ctx.conversation.id, waitedSeconds: Math.round(waitedMs / 1000), error: detail.slice(0, 200) });
          return true;
        }
      } catch (deferErr) {
        console.error("could not put the batch back", errorText(deferErr));
      }
    }
  }

  // Out of options (the rescue window passed, the 24-hour window closed, or the failure is not a provider outage): alert, say the
  // delay line once, and for an AI failure hand the chat to a person so the customer is not left waiting.
  try {
    if (e instanceof InvalidModelOutputError && ctx) {
      await deps.recordFailedUsage(ctx.client.id, e.usage, e.provider, e.model);
    }
    await deps.raiseAlert(ctx?.client.id ?? null, "batch_processing_failed", detail);
  } catch (alertErr) {
    console.error("could not record failure", errorText(alertErr));
  }
  if (ctx && ctx.conversation.handling === "bot" && isWithinWindow(ctx.conversation.lastCustomerMessageAt, now) && !alreadyTold) {
    try {
      await sendGuarded(ctx, deps, now, FALLBACK_REPLY);
    } catch (fallbackErr) {
      console.error("fallback send failed", errorText(fallbackErr));
    }
  }
  if (ctx && aiProblem && ctx.conversation.handling === "bot") {
    const lastMessage = ctx.pending.filter((p) => p.body).map((p) => p.body as string).join(" / ");
    await safely(deps, ctx.client.id, "conversation", () => deps.updateConversation(ctx.client.id, ctx.conversation.id, { handling: "human_active" }));
    await safely(deps, ctx.client.id, "handoff", async () => {
      const { created } = await deps.createHandoff(ctx.client.id, ctx.conversation.id, { source: "failed_answers", reason: SOURCE_LABELS.failed_answers, summary: summaryOrFallback(null, lastMessage) });
      if (created) await deps.notifyOwner(ctx.client.id, { type: "needs_human", conversationId: ctx.conversation.id, contactName: ctx.contact.name, phone: ctx.phone, lastMessage, reason: "failed_answers", summary: summaryOrFallback(null, lastMessage) });
    });
  }
  return false;
}
