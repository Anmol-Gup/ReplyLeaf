import { z } from "zod";
import { parseClockTime, todayInZone } from "./workflow";

// Pure helpers for appointment requests (unit-tested).
//
// How appointments work: the assistant collects the details (what, preferred date and time, notes). The owner then talks to the
// customer themselves, and afterwards sets the status here by hand. Telling the customer is opt-in: the owner ticks "Notify customer"
// when changing the status or the agreed time (WhatsApp if the 24-hour window is open, else email, else the owner is told it was not sent).

type Tone = "brand" | "success" | "warn" | "danger" | "muted"; // same names as components/ui

// The database accepts all eight (migration 0032 added rescheduled and no_show); older records may still carry "reschedule_requested" or "rejected".
export const APPOINTMENT_STATUSES = ["pending", "confirmed", "rescheduled", "reschedule_requested", "rejected", "cancelled", "completed", "no_show"] as const;
export type AppointmentStatus = (typeof APPOINTMENT_STATUSES)[number];

/** The statuses the owner picks from. An older record with another status still shows it, so nothing is hidden. */
export const OWNER_STATUSES = ["pending", "confirmed", "rescheduled", "completed", "no_show", "cancelled"] as const;

/** Confirmed and Rescheduled both carry an agreed date and time, so both need one (and both count as upcoming). */
export const needsSchedule = (s: string) => s === "confirmed" || s === "rescheduled";

export const STATUS_LABELS: Record<AppointmentStatus, string> = {
  pending: "Unconfirmed",
  confirmed: "Confirmed",
  rescheduled: "Rescheduled",
  reschedule_requested: "Reschedule",
  rejected: "Rejected",
  cancelled: "Cancelled",
  completed: "Completed",
  no_show: "No show",
};
export const STATUS_TONES: Record<AppointmentStatus, Tone> = {
  pending: "warn", confirmed: "success", rescheduled: "brand", reschedule_requested: "brand", rejected: "danger", cancelled: "muted", completed: "muted", no_show: "danger",
};

/** "2026-11-20 10am", "2026-11-20", "10am" or "" */
export const whenText = (date: string | null | undefined, time: string | null | undefined) =>
  [date, time].map((x) => x?.trim()).filter(Boolean).join(" ");

export type ApptLike = { status: AppointmentStatus; scheduled_date: string | null; preferred_date: string | null };

/** Confirmed or Rescheduled and not in the past (by its agreed date, else its preferred date; no date at all counts as upcoming). */
export function isUpcoming(a: ApptLike, today: string): boolean {
  if (!needsSchedule(a.status)) return false;
  const d = a.scheduled_date ?? a.preferred_date;
  return !d || d >= today;
}

/** Still unconfirmed although the day asked for has gone by. */
export const isDatePassed = (a: ApptLike, today: string) =>
  (a.status === "pending" || a.status === "reschedule_requested") && /^\d{4}-\d{2}-\d{2}$/.test(a.preferred_date ?? "") && (a.preferred_date as string) < today;

export function overview(rows: ApptLike[], today: string) {
  return {
    pending: rows.filter((r) => r.status === "pending" || r.status === "reschedule_requested").length,
    upcoming: rows.filter((r) => isUpcoming(r, today)).length,
    confirmed: rows.filter((r) => needsSchedule(r.status)).length,
    closed: rows.filter((r) => r.status === "rejected" || r.status === "cancelled" || r.status === "no_show").length,
  };
}

// ---- updating an appointment (dashboard action)
const realDate = (s: string) => {
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s; // Date gives "Invalid Date" for 2026-02-31: never throw
};
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(realDate, "not a real date");

/** What the owner can change: the status, the date and time they agreed with the customer, the customer's email (optional) and a private note. */
export const appointmentUpdateSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(APPOINTMENT_STATUSES),
  scheduled_date: z.union([z.literal(""), isoDate]),
  scheduled_time: z.string().trim().max(60),
  customer_email: z.union([z.literal(""), z.string().trim().email().max(200)]), // optional; the owner fills it in
  notes: z.string().max(2000).transform((v) => v.replace(/\u0000/g, "").trim()).optional(), // not sent = the stored note is left alone
});

export type ScheduleProblem = "date" | "past" | "time";
/**
 * A confirmed appointment needs the agreed date and a clock time ("10:30", "3pm"). The date may not be in the past, judged in the
 * business's time zone (UTC if none is set). The customer's own preferred date and time are never changed by this.
 */
export function validateSchedule(f: { date?: string | null; time?: string | null }, o: { timeZone: string | null; now: Date; checkPast?: boolean }):
  { ok: true; date: string; time: string } | { ok: false; problem: ScheduleProblem; message: string } {
  const date = (f.date ?? "").trim();
  const time = (f.time ?? "").trim();
  if (!isoDate.safeParse(date).success) return { ok: false, problem: "date", message: "Pick the date you agreed with the customer." };
  if (o.checkPast !== false && date < todayInZone(o.now, o.timeZone)) return { ok: false, problem: "past", message: "That date has already passed. Pick today or a later date." };
  if (!time || parseClockTime(time) === null) return { ok: false, problem: "time", message: "Enter the time as a clock time, for example 10:30 or 3pm." };
  return { ok: true, date, time };
}
/** The notice code for a schedule problem. */
export const scheduleNotice = (p: ScheduleProblem) => (p === "date" ? "appt_need_date" : p === "past" ? "appt_date_past" : "appt_need_time");

/**
 * A link that opens WhatsApp to chat with this customer, so the owner can talk to them from their own phone (the WhatsApp Business
 * app). Not an API message: no template, no 24-hour rule, no Meta API charge. Null if the number is not usable.
 */
export function whatsappLink(phone: string | null | undefined, text = ""): string | null {
  const digits = (phone ?? "").replace(/\D/g, "");
  if (digits.length < 7 || digits.length > 15) return null;
  return `https://wa.me/${digits}${text ? `?text=${encodeURIComponent(text.slice(0, 1500))}` : ""}`;
}

/**
 * The customer-facing text for an appointment update. Only the status, the agreed time (when confirmed) and the optional line the owner
 * typed: never internal notes, the assignee or the customer's own details.
 */
export function appointmentStatusMessage(business: string, purpose: string, status: AppointmentStatus, when: string, line: string): string {
  const extra = line.replace(/\s+/g, " ").trim().slice(0, 600);
  const what = purpose.replace(/\s+/g, " ").trim().slice(0, 120);
  const head = `Update from ${business} on your appointment request "${what}":`;
  const tail = extra ? ` ${extra}` : "";
  switch (status) {
    case "confirmed": return `${head} it is confirmed${when ? ` for ${when}` : ""}.${tail} If that time no longer works for you, just reply here and we'll find another.`;
    case "rescheduled": return `${head} it has been rescheduled${when ? ` to ${when}` : ""}.${tail} If that time does not work for you, just reply here and we'll find another.`;
    case "no_show": return `${head} we missed you at your appointment.${tail} If you'd still like to meet, just reply here and we'll find a new time.`;
    case "cancelled": return `${head} it has been cancelled.${tail} If you'd like to book again, just message us here.`;
    case "completed": return `${head} it is marked as completed.${tail} Thank you!`;
    case "rejected": return `${head} we are not able to take this request.${tail}`;
    case "reschedule_requested": return `${head} we need to find a new time.${tail} Please reply here with what suits you.`;
    default: return `${head} it is waiting for our team to confirm.${tail}`;
  }
}

/** The notice code that says what really happened when a customer was told (tickets): sent by WhatsApp, by email, tried but FAILED, or not reachable. */
export const deliveryNotice = (prefix: "appt" | "tkt", channel: "whatsapp" | "email" | "failed" | "none") =>
  `${prefix}_done_${channel === "none" ? "not_sent" : channel}`;
