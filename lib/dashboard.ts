// Small display helpers for the dashboard.
/** Used when the business has not chosen a time zone. */
export const DEFAULT_ZONE = "Asia/Kolkata";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** The calendar and clock parts of an instant as read in a time zone. */
const parts = (iso: string, zone: string) => {
  const o: Record<string, string> = {};
  for (const p of new Intl.DateTimeFormat("en-GB", { timeZone: zone, year: "numeric", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(iso))) o[p.type] = p.value;
  return { year: o.year, month: MONTHS[Number(o.month) - 1], day: Number(o.day), time: `${o.hour}:${o.minute}` };
};

/** "24 Oct 2026, 19:35" in the business's time zone. */
export const fmt = (iso: string | null | undefined, zone: string = DEFAULT_ZONE) => {
  if (!iso) return "-";
  const p = parts(iso, zone);
  return `${p.day} ${p.month} ${p.year}, ${p.time}`;
};

export const NOTICES: Record<string, { kind: "ok" | "warn" | "error"; text: string }> = {
  saved: { kind: "ok", text: "Saved." },
  replies_off: { kind: "ok", text: "The assistant will not reply to this person. Their messages still arrive here." },
  replies_on: { kind: "ok", text: "The assistant can reply to this person again." },
  info_saved: { kind: "ok", text: "Saved. Your assistant uses this information now." },
  answer_added: { kind: "ok", text: "Answer added to your information." },
  info_too_long: { kind: "error", text: "That is more than your assistant can read (20,000 characters). Nothing was changed. Shorten the file and try again." },
  window_closed: { kind: "warn", text: "Not sent: the 24-hour WhatsApp window has closed for this customer. You can reply again once they message you (template messages come in a later phase)." },
  take_over_first: { kind: "warn", text: "Take over the conversation before replying, so the assistant stays silent." },
  send_failed: { kind: "error", text: "WhatsApp rejected the message. Nothing was sent. The admin has the details." },
  invalid: { kind: "error", text: "Some values were invalid. Please check and try again." },
  note_updated: { kind: "ok", text: "Note updated." },
  note_added: { kind: "ok", text: "Note added." },
  note_empty: { kind: "warn", text: "Write something in the note first." },
  notes_needs_update: { kind: "error", text: "Notes aren't available just yet. We're finishing a quick setup on our side, so your note was not saved. Please try again in a little while." },
  record_deleted: { kind: "ok", text: "Deleted." },
  deleted: { kind: "ok", text: "The contact and all their messages were deleted." },
  extract_failed: { kind: "error", text: "That file could not be used." },
  not_found: { kind: "error", text: "Not found." },
  appt_done: { kind: "ok", text: "Appointment updated." },
  appt_nothing_to_notify: { kind: "warn", text: "Saved. Nothing was sent to the customer because the status and the agreed time did not change." },
  appt_done_whatsapp: { kind: "ok", text: "Appointment updated. The message was sent to the customer on WhatsApp (WhatsApp confirms delivery afterwards)." },
  appt_done_email: { kind: "ok", text: "Appointment updated. The WhatsApp window had closed, so the message was sent to the customer by email." },
  appt_done_failed: { kind: "error", text: "Appointment updated, but sending the message to the customer FAILED, so they have not been told." },
  appt_done_not_sent: { kind: "warn", text: "Appointment updated, but the customer was NOT told: the 24-hour WhatsApp window has closed and there is no email on file for them. Use Message on WhatsApp at the top of the page to contact them yourself." },
  appt_need_date: { kind: "error", text: "To confirm, pick the date of the appointment." },
  appt_date_past: { kind: "error", text: "That date has already passed. Pick today or a later date." },
  appt_need_time: { kind: "error", text: "To confirm, enter the time as a clock time, for example 10:30 or 3pm." },
  tkt_done_failed: { kind: "error", text: "Ticket updated, but sending the message to the customer FAILED, so they have not been told." },
  appt_needs_update: { kind: "error", text: "This isn't available just yet. We're finishing a quick setup on our side, so nothing was changed. Please try again in a little while." },
  appt_conflict: { kind: "error", text: "Another open request for the same thing already exists for this customer, so this one could not be set back to open." },
  appt_failed: { kind: "error", text: "The appointment could not be saved. Refresh and try again." },
  subscription_required: { kind: "warn", text: "That needs an active subscription. Subscribe or update your payment method below. You can still view and export your data." },
  ai_key_saved: { kind: "ok", text: "Your AI key is saved and working. Chats that were waiting because of the key were handed back to the assistant." },
  ai_key_saved_unverified: { kind: "warn", text: "Your AI key is saved, but we couldn't check it just now (the provider didn't answer). It will be used on the next message; if it is wrong you will be emailed." },
  ai_key_refused: { kind: "error", text: "The provider refused that key, so nothing was saved. Check that you copied it completely, that it belongs to the provider you chose, and that it hasn't been revoked." },
  ai_key_format: { kind: "error", text: "That doesn't look like a key for the provider you chose. Nothing was saved." },
  ai_key_empty: { kind: "error", text: "Paste your AI key first." },
  ai_key_removed: { kind: "warn", text: "Your AI key was removed. The assistant is off until you add a new one." },
  notif_invalid: { kind: "error", text: "One of the email addresses is not valid (or there are more than 5 additional addresses). Nothing was changed." },
  handoff_needs_update: { kind: "error", text: "This isn't available just yet. We're finishing a quick setup on our side, so nothing was changed. Please try again in a little while." },
  assigned_other: { kind: "warn", text: "Another team member is already handling this conversation, so nothing was changed." },
  tkt_needs_update: { kind: "error", text: "This isn't available just yet. We're finishing a quick setup on our side, so nothing was changed. Please try again in a little while." },
  tkt_bad_transition: { kind: "error", text: "That status change is not allowed from the ticket's current status. Pick one of the statuses offered." },
  tkt_bad_assignee: { kind: "error", text: "That is not a valid email address, so the ticket was not assigned." },
  tkt_nothing_to_notify: { kind: "warn", text: "Saved. Nothing was sent to the customer because the status did not change." },
  tkt_note_added: { kind: "ok", text: "Note added." },
  tkt_note_empty: { kind: "error", text: "Write something before adding a note." },
  tkt_saved: { kind: "ok", text: "Ticket updated." },
  tkt_done_whatsapp: { kind: "ok", text: "Ticket updated. The message was sent to the customer on WhatsApp (WhatsApp confirms delivery afterwards)." },
  tkt_done_email: { kind: "ok", text: "Ticket updated. The WhatsApp window had closed, so the message was sent to the customer by email." },
  tkt_done_not_sent: { kind: "warn", text: "Ticket updated, but the customer was NOT told: the 24-hour WhatsApp window has closed and there is no email on file for them. Use Message on WhatsApp at the top of the page to contact them yourself." },
  lead_saved: { kind: "ok", text: "Lead updated." },
  handoff_updated: { kind: "ok", text: "Handoff updated." },
  assign_email_failed: { kind: "warn", text: "Assigned, but the email to that person could not be sent." },
  handoff_updated_no_email: { kind: "warn", text: "Assigned, but the email to that person could not be sent." },
  handoff_resolved: { kind: "ok", text: "Marked as resolved. The assistant stays silent in that chat until you resume it, or the quiet time in Settings passes." },
  handoff_resumed: { kind: "ok", text: "Done. The assistant is replying to that customer again." },
  handoff_resumed_all: { kind: "ok", text: "Done. The assistant is replying in those chats again." },
  handoff_failed: { kind: "error", text: "That change was not allowed (it may already be resolved or taken over). Refresh and try again." },
};

// ---- display helpers (pure, unit-tested) ----

const pad = (n: number) => String(n).padStart(2, "0");

/** "19:35" in the business's time zone, for chat bubbles. */
export const fmtTime = (iso: string | null | undefined, zone: string = DEFAULT_ZONE) => (iso ? parts(iso, zone).time : "");

/** "24 Oct" in the business's time zone, for day dividers and lists. */
export const fmtDay = (iso: string | null | undefined, zone: string = DEFAULT_ZONE) => {
  if (!iso) return "";
  const p = parts(iso, zone);
  return `${p.day} ${p.month}`;
};

/** Plain-language state of the 24-hour WhatsApp window. */
export function windowStatus(lastCustomerMessageAt: string | null | undefined, now = new Date()): { open: boolean; label: string } {
  if (!lastCustomerMessageAt) return { open: false, label: "Closed: this customer has not messaged yet" };
  const msLeft = new Date(lastCustomerMessageAt).getTime() + 24 * 60 * 60 * 1000 - now.getTime();
  if (msLeft <= 0) return { open: false, label: "Closed: you can reply once they message again" };
  const h = Math.floor(msLeft / 3_600_000);
  const m = Math.floor((msLeft % 3_600_000) / 60_000);
  return { open: true, label: `Open: closes in ${h}h ${pad(m)}m` };
}

/** Case-insensitive "contains any" used by the list search boxes. */
export const matches = (query: string | undefined, ...fields: (string | null | undefined)[]) => {
  const q = (query ?? "").trim().toLowerCase();
  return !q || fields.some((f) => (f ?? "").toLowerCase().includes(q));
};

export const clip = (s: string | null | undefined, n = 70) => (s && s.length > n ? `${s.slice(0, n)}...` : (s ?? ""));
