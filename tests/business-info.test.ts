import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { appendAnswer, MAX_INFO_CHARS, missingDetails } from "../lib/business-info";
import { extractText } from "../lib/kb/extract";
import { doneSteps, goLiveSteps } from "../lib/go-live";
import { repliesOff, withRepliesOff } from "../lib/auto-reply";
import { formToWorkflowInput, workflowSettingsSchema } from "../lib/workflow-settings";

test("the downloadable example can be read and has every detail customers ask about", () => {
  const { text } = extractText("business-info-example.docx", readFileSync("public/business-info-example.docx"));
  assert.match(text, /Haircut/);
  assert.deepEqual(missingDetails(text), []);
  assert.ok(text.length < MAX_INFO_CHARS);
});

test("missing details are pointed out, and an answer is added as a question and answer", () => {
  assert.deepEqual(missingDetails("We cut hair."), ["prices", "opening hours", "address", "phone number or email"]);
  assert.equal(appendAnswer("A salon.\r\n", "Do you  take cards?", " Yes. "), "A salon.\n\nQ: Do you take cards?\nA: Yes.");
  assert.equal(appendAnswer(null, "Open Sunday?", "No"), "Q: Open Sunday?\nA: No");
});

test("appointments take the opening hours when 'same hours' is ticked", () => {
  const form: Record<string, string> = { same_hours: "on", b_day_sat: "on", b_open_time: "10:00", b_close_time: "20:00", b_timezone: "Asia/Kolkata", open_time: "09:00" };
  const s = workflowSettingsSchema.parse(formToWorkflowInput((n) => form[n] ?? null));
  assert.deepEqual([s.appointments.workingDays, s.appointments.openTime, s.appointments.closeTime, s.appointments.timezone], [["sat"], "10:00", "20:00", "Asia/Kolkata"]);
});

test("the no-reply tag is added and removed without touching other tags", () => {
  assert.deepEqual(withRepliesOff(["vip"], true), ["no auto reply", "vip"]);
  assert.deepEqual(withRepliesOff(["No Auto Reply", "vip"], false), ["vip"]);
  assert.equal(repliesOff(["no auto reply"]), true);
});

test("go-live steps match how the business pays for AI, and done ones are read safely", () => {
  assert.deepEqual(goLiveSteps({ ownKey: false, provider: "gemini" }).map((s) => s.id), ["meta_payment"]);
  assert.match(goLiveSteps({ ownKey: true, provider: "openai" })[1].title, /OpenAI/);
  assert.deepEqual(doneSteps({ go_live_done: ["meta_payment", 3] }), ["meta_payment"]);
  assert.deepEqual(doneSteps(undefined), []);
});
