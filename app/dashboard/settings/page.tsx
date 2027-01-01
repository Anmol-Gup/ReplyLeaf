import { requireZone } from "../../../lib/auth/zone";
import Link from "next/link";
import SubmitButton from "../../../components/SubmitButton";
import TimezoneSelect from "../../../components/TimezoneSelect";
import WorkflowCard from "../../../components/WorkflowCard";
import { Alert, Badge, Card, PageHeader } from "../../../components/ui";
import { requireClient } from "../../../lib/auth/session";
import Notice from "../Notice";
import GoLiveCard from "../../../components/GoLiveCard";
import { doneSteps, goLiveSteps } from "../../../lib/go-live";
import OnboardingBanner from "../OnboardingBanner";
import { updateSettings } from "../actions";
import { maskedKey, PROVIDER_LABELS, type AiMode, type KeyProvider, type KeyStatus } from "../../../lib/ai-keys";
import { fmt } from "../../../lib/dashboard";
import { displayNumber } from "../../../lib/whatsapp/display-number";
import { assistantSetup, parseTab, SETTINGS_TABS } from "../../../lib/settings-tabs";
import { removeAiKey, saveAiKey, setPlatformProvider, updateNotifications, updateWorkflows } from "./actions";
import { BILLING_STATUS_UNAVAILABLE, detectEligibility, ELIGIBILITY_LABELS, FREE_SERVICE_MESSAGES, monthBounds, summariseUsage, WHATSAPP_MANAGER_URL, type UsageRow } from "../../../lib/wa-usage";
import ChangeAwareSubmit from "../../../components/ChangeAwareSubmit";
import { businessHours, parseWorkflowSettings, WEEKDAYS, WEEKDAY_LABELS } from "../../../lib/workflow-settings";

// Every IANA zone this server knows (Node 20+). A zone saved earlier that is missing here is still listed.
// Some systems list "Asia/Calcutta" and not "Asia/Kolkata", so the common names are added explicitly.
const TIME_ZONES = [...new Set(["UTC", "Asia/Kolkata", ...Intl.supportedValuesOf("timeZone")])].sort();

// Settings are split into tabs (?tab=ai|workflows|notifications|whatsapp), each with ONE save button
// (the AI tab has its own small forms because the key is handled separately and never read back).
// Every form and server action is unchanged apart from where it sends you afterwards.
export default async function Settings({ searchParams }: { searchParams: Promise<{ notice?: string; tab?: string }> }) {
  const { notice, tab: rawTab } = await searchParams;
  const tab = parseTab(rawTab);
  const { db, clientId, user } = await requireClient();
  const zone = await requireZone();
  const { data: c } = await db.from("clients")
    .select("name, booking_link, ai_provider, ai_mode, ai_key_status, ai_key_last4, ai_key_checked_at, owner_email, monthly_message_cap, wa_phone_number_id, wa_free_allowance, wa_free_tier_seen_at, wa_paid_service_seen_at, onboarding_status, onboarding_step, status, workflow_settings").eq("id", clientId).single();
  const { data: n } = await db.from("notification_settings").select("primary_email, additional_emails, appointment_notifications, lead_notifications, handoff_notifications, ticket_notifications, delivery").eq("client_id", clientId).maybeSingle();
  const w = parseWorkflowSettings(c?.workflow_settings);
  const bh = businessHours(w);
  const sameHours = bh.openTime === w.appointments.openTime && bh.closeTime === w.appointments.closeTime && bh.timezone === w.appointments.timezone && bh.workingDays.join() === w.appointments.workingDays.join();
  const mode = (c?.ai_mode ?? "platform") as AiMode;
  const status = (c?.ai_key_status ?? "none") as KeyStatus;
  const provider = (c?.ai_provider ?? "gemini") as KeyProvider;
  const setup = assistantSetup({
    mode, hasKey: status !== "none", keyStatus: status,
    hasPhone: Boolean(c?.wa_phone_number_id), onboardingStatus: c?.onboarding_status ?? null, clientStatus: c?.status ?? null,
  });
  // WhatsApp tab only: this month's delivered service messages, for the free-allowance line (same figures as the Usage page).
  const eligibility = detectEligibility(c ?? {});
  let delivered: number | null = null;
  if (tab === "whatsapp" && c?.wa_phone_number_id) {
    const { start, next } = monthBounds(new Date(), w.appointments.timezone);
    const { data: u, error: uErr } = await db.rpc("wa_usage_summary", { p_client_id: clientId, p_since: start.toISOString(), p_until: next.toISOString() });
    if (!uErr) delivered = summariseUsage((u ?? []) as UsageRow[], eligibility).reduce((n, x) => n + x.deliveredService, 0);
  }
  const number = tab === "whatsapp" && c?.wa_phone_number_id ? await displayNumber(clientId, c.wa_phone_number_id) : null;
  const done = doneSteps(user.user_metadata);
  const toDo = c?.wa_phone_number_id ? goLiveSteps({ ownKey: mode === "byok", provider: provider === "openai" ? "openai" : "gemini" }).filter((s) => !done.includes(s.id)) : [];
  const needsAttention = new Set(setup.steps.filter((x) => !x.done).map((x) => x.tab));
  const current = SETTINGS_TABS.find((t) => t.id === tab)!;

  return (
    <>
      <PageHeader title="Settings" description="Set up your assistant, what it collects, and who hears about it." />
      <Notice code={notice} />

      {!setup.ready && (
        <div style={{ marginBottom: 16 }}>
          <Alert kind="warn">
            <b>Your assistant is not answering customers yet.</b> It starts replying as soon as these steps are done:
            <ul className="setup" style={{ marginTop: 10 }}>
              {setup.steps.map((x) => (
                <li key={x.id}>
                  <span className={`tick${x.done ? " done" : ""}`} aria-hidden="true">{x.done ? "✓" : "!"}</span>
                  <span>
                    <b>{x.title}</b>{x.done ? "" : <> <Link href={`/dashboard/settings?tab=${x.tab}`}>Go to {SETTINGS_TABS.find((t) => t.id === x.tab)!.label}</Link></>}
                    {!x.done && <><br /><span className="muted">{x.detail}</span></>}
                  </span>
                </li>
              ))}
            </ul>
          </Alert>
        </div>
      )}

      <GoLiveCard steps={toDo} />

      <nav className="settings-tabs" aria-label="Settings sections">
        {SETTINGS_TABS.map((t) => (
          <Link key={t.id} href={`/dashboard/settings?tab=${t.id}`} aria-current={t.id === tab ? "page" : undefined}>
            {t.label}{needsAttention.has(t.id) && <span className="dot" title="Needs attention" />}
          </Link>
        ))}
      </nav>
      <p className="muted" style={{ marginBottom: 16 }}>{current.blurb}</p>

      {tab === "ai" && (
        <section className="stack">
          <form action={updateSettings}>
            <Card title="Assistant configuration" description="How the assistant names your business. Add your business details on the About your business page.">
              <div className="stack">
                <label className="field">Business name<input name="name" required maxLength={100} defaultValue={c?.name ?? ""} /></label>
                <div className="row">
                  <ChangeAwareSubmit pendingText="Saving...">Save name</ChangeAwareSubmit>
                  <Link href="/dashboard/knowledge">About your business</Link>
                </div>
              </div>
            </Card>
          </form>
        <Card title="AI connection" description={mode === "byok"
          ? "Your assistant uses YOUR AI account, so your AI provider bills you directly for what it uses. Your key is stored encrypted and is never shown again."
          : "Your assistant currently uses the platform's AI, which is included for you. You can switch to your own AI account at any time."}
          actions={mode === "byok"
            ? status === "valid" ? <Badge tone="success">Key working</Badge> : status === "unverified" ? <Badge tone="warn">Key saved, not checked</Badge> : status === "invalid" ? <Badge tone="danger">Key refused</Badge> : <Badge tone="danger">No key</Badge>
            : <Badge tone="brand">Platform AI</Badge>}>
          <div className="stack">
            {mode === "byok" && status !== "none" && (
              <p className="muted">Using {PROVIDER_LABELS[provider]} with the key ending <b>{maskedKey(c?.ai_key_last4)}</b>{c?.ai_key_checked_at ? ` (last checked ${fmt(c.ai_key_checked_at, zone)})` : ""}.</p>
            )}
            {!(mode === "byok" && status === "valid") && (
              <details open={mode === "byok" && status === "none"}>
                <summary><b>How do I get a key?</b></summary>
                <p style={{ marginTop: 8 }}>A key is a long password that lets your assistant use your own AI account.</p>
                <p><b>Google Gemini</b></p>
                <ol>
                  <li>Open <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener noreferrer">Google AI Studio</a> and sign in with your Google account.</li>
                  <li>Press <b>Create API key</b>.</li>
                  <li><b>Turn on billing</b> for that key&apos;s project.</li>
                  <li>Copy the key.</li>
                  <li>Come back here, choose Google Gemini, paste it and press <b>Save key</b>.</li>
                </ol>
                <p><b>OpenAI</b></p>
                <ol>
                  <li>Open <a href="https://platform.openai.com/api-keys" target="_blank" rel="noopener noreferrer">OpenAI&apos;s API keys page</a> and sign in.</li>
                  <li>Add a payment method under Billing.</li>
                  <li>Create a new secret key and copy it.</li>
                  <li>Paste it here and press <b>Save key</b>.</li>
                </ol>
                <p className="hint"><b>Use a paid key.</b> On Google&apos;s free tier, what you send can be used to improve Google&apos;s products, and WhatsApp&apos;s terms do not allow customer chats to be used for training. Never share your key with anyone.</p>
              </details>
            )}
            {mode === "byok" && status === "valid" && provider === "gemini" && <p className="hint">Make sure billing is on for your key&apos;s Google project. Free-tier content can be used by Google, which WhatsApp&apos;s terms do not allow for customer chats.</p>}
            <form action={saveAiKey} className="stack">
              <label className="field">AI provider
                <select name="ai_provider" defaultValue={provider}>
                  <option value="gemini">{PROVIDER_LABELS.gemini}</option>
                  <option value="openai">{PROVIDER_LABELS.openai}</option>
                </select>
              </label>
              <label className="field">{mode === "byok" && status !== "none" ? "Replace your key" : "Your AI key"}
                <span className="hint">Create it in your provider&apos;s dashboard (Google AI Studio for Gemini, platform.openai.com for OpenAI). We check it before saving, and it is stored encrypted.</span>
                <input name="ai_key" type="password" autoComplete="off" spellCheck={false} maxLength={300} placeholder="Paste your key" />
              </label>
              <div><ChangeAwareSubmit pendingText="Checking and saving...">{mode === "byok" && status !== "none" ? "Replace key" : "Save key"}</ChangeAwareSubmit></div>
            </form>
            {mode === "byok" && status !== "none" && (
              <form action={removeAiKey}>
                <SubmitButton variant="danger" pendingText="Removing...">Remove my key</SubmitButton>
                <p className="muted" style={{ marginTop: 6 }}>The assistant stops replying until you add another key.</p>
              </form>
            )}
            {mode === "platform" && (
              <form action={setPlatformProvider} className="row">
                <label className="field">Platform AI provider
                  <select name="ai_provider" defaultValue={provider}>
                    <option value="gemini">{PROVIDER_LABELS.gemini}</option>
                    <option value="openai">{PROVIDER_LABELS.openai}</option>
                  </select>
                </label>
                <ChangeAwareSubmit pendingText="Saving...">Save provider</ChangeAwareSubmit>
              </form>
            )}
          </div>
        </Card>
        </section>
      )}

      {tab === "workflows" && (
        <form action={updateWorkflows} className="stack">
          <section className="card stack">
            <h2>Opening hours</h2>
            <p className="muted">When your business is open.</p>
            <fieldset className="field"><legend>Working days </legend>
              <div className="row">
                {WEEKDAYS.map((d) => <label key={d} className="check"><input type="checkbox" name={`b_day_${d}`} defaultChecked={bh.workingDays.includes(d)} /> {WEEKDAY_LABELS[d]}</label>)}
              </div>
            </fieldset>
            <label className="field">Time zone <span className="hint">The hours below are in this zone.</span>
              <TimezoneSelect name="b_timezone" defaultValue={bh.timezone} zones={[...new Set([...(bh.timezone ? [bh.timezone] : []), ...TIME_ZONES])].sort()} />
            </label>
            <div className="row">
              <label className="field">Opens <input type="time" name="b_open_time" defaultValue={bh.openTime} /></label>
              <label className="field">Closes <input type="time" name="b_close_time" defaultValue={bh.closeTime} /></label>
            </div>
            <p className="hint">Keep these the same as the timings in your business file, and put your phone or email in that file.</p>
          </section>
          {/* A rarely used box is shown only when it already holds text, so nothing the assistant follows is ever hidden. */}
          <WorkflowCard name="appointments_enabled" title="Appointment requests" switchLabel="Collect appointment requests" defaultChecked={w.appointments.enabled}
            always={<>
              <fieldset className="field"><legend>How should customers book?</legend>
                <label className="check"><input type="radio" name="booking_mode" value="collect" defaultChecked={!c?.booking_link} /> Collect a date and time, and I confirm it</label>
                <label className="check"><input type="radio" name="booking_mode" value="link" defaultChecked={Boolean(c?.booking_link)} /> Send my booking link (Calendly and similar)</label>
              </fieldset>
              <label className="field when-link">Booking link
                <input name="booking_link" type="url" maxLength={500} defaultValue={c?.booking_link ?? ""} placeholder="https://calendly.com/your-name" />
              </label>
            </>}
            description="What happens when a customer wants to book.">

            <div className="stack when-collect">
            {sameHours ? <><input type="hidden" name="same_hours" value="on" /><p className="hint">Appointments are taken during your opening hours above.</p></> : (<>
            <label className="check same-hours"><input type="checkbox" name="same_hours" defaultChecked={sameHours} /> Take appointments during my opening hours</label>
            <div className="stack own-hours">
            <fieldset className="field"><legend>Working days <span className="hint">Information for the assistant. It never promises that a time is free: there is no calendar connection.</span></legend>
              <div className="row">
                {WEEKDAYS.map((d) => <label key={d} className="check"><input type="checkbox" name={`day_${d}`} defaultChecked={w.appointments.workingDays.includes(d)} /> {WEEKDAY_LABELS[d]}</label>)}
              </div>
            </fieldset>
            <label className="field">Time zone <span className="hint">Your opening hours and &quot;today&quot; are in this zone. The assistant uses it to understand dates like &quot;tomorrow&quot;.</span>
              <TimezoneSelect name="timezone" defaultValue={w.appointments.timezone} zones={[...new Set([...(w.appointments.timezone ? [w.appointments.timezone] : []), ...TIME_ZONES])].sort()} />
            </label>
            <div className="row">
              <label className="field">Opens <input type="time" name="open_time" defaultValue={w.appointments.openTime} /></label>
              <label className="field">Closes <input type="time" name="close_time" defaultValue={w.appointments.closeTime} /></label>
            </div>
            </div>
            </>)}
            {w.appointments.instructions && <label className="field">Extra instructions
              <textarea name="appointment_instructions" rows={3} maxLength={1000} defaultValue={w.appointments.instructions} />
            </label>}
            </div>
          </WorkflowCard>
          <WorkflowCard name="enquiries_enabled" title="Project enquiries" switchLabel="Collect project enquiries" defaultChecked={w.enquiries.enabled}
            description="Collects what a customer needs and saves a lead once they confirm.">

            {w.enquiries.services.length > 0 && <label className="field">Services you offer <span className="hint">One per line. The assistant offers nothing else.</span>
              <textarea name="services" rows={4} defaultValue={w.enquiries.services.join("\n")} />
            </label>}
            <label className="field">Questions to ask every customer (optional) <span className="hint">One per line. Name, budget and timing are already asked.</span>
              <textarea name="questions" rows={3} defaultValue={w.enquiries.questions.join("\n")} />
            </label>
            {w.enquiries.instructions && <label className="field">Extra instructions
              <textarea name="enquiry_instructions" rows={3} maxLength={1000} defaultValue={w.enquiries.instructions} />
            </label>}
          </WorkflowCard>
          <WorkflowCard name="support_enabled" title="Tickets" switchLabel="Log tickets" defaultChecked={w.support.enabled}
            description="Logs a customer's problem and gives them a ticket number. It never promises a refund or fix.">

            <p className="hint">Nothing else to set up. The response time under Human handoff is used for tickets too.</p>
            {w.support.categories.length > 0 && <label className="field">Categories <span className="hint">One per line.</span>
              <textarea name="support_categories" rows={3} defaultValue={w.support.categories.join("\n")} />
            </label>}
            {w.support.responseTime && w.support.responseTime !== w.handoff.responseTime && <label className="field">Response time for tickets
              <input name="support_response_time" maxLength={100} defaultValue={w.support.responseTime} />
            </label>}
            {w.support.instructions && <label className="field">Extra instructions
              <textarea name="support_instructions" rows={3} maxLength={1000} defaultValue={w.support.instructions} />
            </label>}
          </WorkflowCard>
          <WorkflowCard name="handoff_enabled" title="Human handoff" switchLabel="Hand chats over to my team" defaultChecked={w.handoff.enabled}
            description="When a customer asks for a person, the assistant stops and you are emailed. WhatsApp expects a way to reach a person.">

            <label className="field">Expected response time (optional) <span className="hint">The assistant may tell customers this. Leave empty and it promises no time.</span>
              <input name="response_time" maxLength={100} defaultValue={w.handoff.responseTime} placeholder="within 1 business day" />
            </label>
            {w.handoff.escalationInstructions && <label className="field">Also hand over when...
              <textarea name="escalation_instructions" rows={3} maxLength={1000} defaultValue={w.handoff.escalationInstructions} />
            </label>}
            <label className="field">Give the chat back to the assistant <span className="hint">Counted from your last reply. A customer you have not answered yet stays on the list.</span>
              <select name="resume_after_hours" defaultValue={String(w.handoff.resumeAfterHours)}>
                {[[1, "After 1 hour"], [4, "After 4 hours"], [12, "After 12 hours"], [24, "After 1 day"], [72, "After 3 days"], [0, "Never, I will do it myself"]].map(([v, t]) => <option key={v} value={v}>{t}</option>)}
              </select>
            </label>
          </WorkflowCard>
          <div><ChangeAwareSubmit pendingText="Saving...">Save workflows</ChangeAwareSubmit></div>
        </form>
      )}

      {tab === "notifications" && (
        <form action={updateNotifications} className="stack">
        <Card title="Email notifications" description="Who is emailed about appointment requests, project enquiries and chats that need a person.">
          <div className="stack">
            <label className="field">Main email <input type="email" name="primary_email" maxLength={200} defaultValue={n?.primary_email ?? c?.owner_email ?? ""} /></label>
            <label className="field">Additional recipients <span className="hint">Up to 5, separated by commas or new lines.</span>
              <textarea name="additional_emails" rows={2} defaultValue={(n?.additional_emails ?? []).join("\n")} />
            </label>
            <fieldset className="field">
              <legend>How often <span className="hint">For project enquiries, appointment requests and tickets. The daily summary also lists new contacts. A chat that needs a person is always emailed straight away.</span></legend>
              <label className="check"><input type="radio" name="delivery" value="daily" defaultChecked={(n?.delivery ?? "daily") === "daily"} /> One summary a day (recommended)</label>
              <label className="check"><input type="radio" name="delivery" value="immediate" defaultChecked={n?.delivery === "immediate"} /> An email for each one as it happens</label>
            </fieldset>
            <label className="check"><input type="checkbox" name="appointment_notifications" defaultChecked={n?.appointment_notifications ?? true} /> Appointment requests and changes</label>
            <label className="check"><input type="checkbox" name="lead_notifications" defaultChecked={n?.lead_notifications ?? true} /> New project enquiries</label>
            <label className="check"><input type="checkbox" name="ticket_notifications" defaultChecked={n?.ticket_notifications ?? true} /> Tickets</label>
            <label className="check"><input type="checkbox" name="handoff_notifications" defaultChecked={n?.handoff_notifications ?? true} /> Chats that need a person</label>
          </div>
        </Card>
          <div><ChangeAwareSubmit pendingText="Saving...">Save notifications</ChangeAwareSubmit></div>
        </form>
      )}

      {tab === "whatsapp" && (
        <Card title="WhatsApp connection" description="The WhatsApp Business number your customers message.">
          <div className="stack">
            <OnboardingBanner status={c?.onboarding_status} step={c?.onboarding_step} />
            {number && <p>Your number: <b>{number}</b></p>}
            {c?.wa_phone_number_id
              ? <details><summary className="muted">Technical details</summary><p className="muted">Phone number ID: <b>{c.wa_phone_number_id}</b>{mode === "platform" && <> · Monthly reply cap: {c?.monthly_message_cap} (set by the platform admin)</>}</p></details>
              : <Alert kind="warn">No WhatsApp number is connected yet. <Link href="/onboarding">Connect WhatsApp</Link></Alert>}
            <details>
              <summary><b>How charges work</b></summary>
              <ul className="muted" style={{ margin: 0, paddingLeft: 18 }}>
                <li><b>24-hour rule:</b> the assistant can reply freely for 24 hours after a customer&apos;s last message. After that WhatsApp only allows pre-approved templates, which Replyleaf does not send, so a late reply will not go out. Customers can message you again to reopen the window.</li>
                <li><b>Who charges what:</b> your Replyleaf subscription is separate. Meta bills WhatsApp messaging to your own WhatsApp Business Account.</li>
                <li><b>Free allowance:</b> Meta gives eligible numbers {FREE_SERVICE_MESSAGES.toLocaleString()} free service messages a month. {ELIGIBILITY_LABELS[eligibility]}{eligibility === "unknown" ? " yet (it is detected automatically from the delivery reports from WhatsApp)" : ""}.{delivered !== null && <> {delivered.toLocaleString()} delivered this month.</>} <Link href="/dashboard/usage">See Usage</Link>.</li>
                <li><b>Prices</b> differ by country and message type and change over time, so they are not shown here. See <a href="https://developers.facebook.com/docs/whatsapp/pricing" target="_blank" rel="noopener noreferrer">Meta&apos;s pricing page</a>.</li>
              </ul>
            <p className="muted"><b>WhatsApp billing:</b> {BILLING_STATUS_UNAVAILABLE}. Replyleaf cannot see your Meta payment method or its status. Keep a payment method on your Meta account: delivery of service messages can stop once the free ones are used if there is none. Check it in <a href={WHATSAPP_MANAGER_URL} target="_blank" rel="noopener noreferrer">WhatsApp Manager</a> or with your messaging provider. Replyleaf never asks for or stores card details.</p>
            </details>
          </div>
        </Card>
      )}
    </>
  );
}
