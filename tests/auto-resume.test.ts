import assert from "node:assert/strict";
import test from "node:test";
import { shouldResume, type QuietInput } from "../lib/auto-resume";
import { isDatePassed } from "../lib/appointments";
import { conversationStateOf } from "../lib/conversation-state";
import { fetchAll } from "../lib/fetch-all";
import { formToWorkflowInput, parseWorkflowSettings } from "../lib/workflow-settings";

const now = new Date("2026-06-02T12:00:00Z");
const ago = (h: number) => new Date(now.getTime() - h * 3_600_000).toISOString();
const chat = (p: Partial<QuietInput>): QuietInput => ({ handling: "human_active", open: null, lastOwnerMessageAt: null, resolvedAt: null, ...p });
const open = (source: string, h: number) => ({ source, createdAt: ago(h), updatedAt: ago(h) });

test("a chat the owner answered goes back after the quiet hours, not before", () => {
  assert.equal(shouldResume(chat({ open: open("owner", 30), lastOwnerMessageAt: ago(13) }), 12, now), true);
  assert.equal(shouldResume(chat({ open: open("owner", 30), lastOwnerMessageAt: ago(2) }), 12, now), false);
  assert.equal(shouldResume(chat({ resolvedAt: ago(20) }), 12, now), true);
  assert.equal(shouldResume(chat({ open: open("customer_request", 30), lastOwnerMessageAt: ago(13) }), 12, now), true);
});

test("an unanswered request, a bot chat, 'never' and unknown times do not resume", () => {
  assert.equal(shouldResume(chat({ open: open("customer_request", 900) }), 12, now), false);
  assert.equal(shouldResume(chat({ open: open("customer_request", 30), lastOwnerMessageAt: ago(40) }), 12, now), false);
  assert.equal(shouldResume(chat({ handling: "bot", resolvedAt: ago(90) }), 12, now), false);
  assert.equal(shouldResume(chat({ open: open("owner", 90) }), 0, now), false);
  assert.equal(shouldResume(chat({}), 12, now), false);
});

test("the quiet hours default to 12 and can be set to never", () => {
  assert.equal(parseWorkflowSettings({}).handoff.resumeAfterHours, 12);
  const form = formToWorkflowInput((n) => (n === "resume_after_hours" ? "0" : null)) as { handoff: { resumeAfterHours: number } };
  assert.equal(form.handoff.resumeAfterHours, 0);
});

test("a phone reply counts as the owner's chat, not as waiting", () => {
  assert.equal(conversationStateOf("human_active", { status: "human_active", assigned_user_id: null }, "me"), "mine");
  assert.equal(conversationStateOf("human_active", { status: "requested", assigned_user_id: null }, "me"), "waiting");
});

test("only an unconfirmed appointment with a past date is marked", () => {
  const a = { status: "pending" as const, scheduled_date: null, preferred_date: "2026-06-01" };
  assert.equal(isDatePassed(a, "2026-06-02"), true);
  assert.equal(isDatePassed(a, "2026-06-01"), false);
  assert.equal(isDatePassed({ ...a, status: "confirmed" }, "2026-06-02"), false);
  assert.equal(isDatePassed({ ...a, preferred_date: "next week" }, "2026-06-02"), false);
});

test("fetchAll reads every page", async () => {
  const rows = Array.from({ length: 2500 }, (_, i) => i);
  const r = await fetchAll(async (from, to) => ({ data: rows.slice(from, to + 1), error: null }));
  assert.equal(r.data.length, 2500);
});
