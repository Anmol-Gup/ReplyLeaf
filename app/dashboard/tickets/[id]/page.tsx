import { requireZone } from "../../../../lib/auth/zone";
import CustomerCard from "../../../../components/CustomerCard";
import Link from "next/link";
import { notFound } from "next/navigation";
import ConfirmForm from "../../../../components/ConfirmForm";
import { editNote } from "../../note-actions";
import ActivityList, { type ActivityItem } from "../../../../components/ActivityList";
import SubmitButton from "../../../../components/SubmitButton";
import Icon, { type IconName } from "../../../../components/Icon";
import InlineProp from "../../../../components/InlineProp";
import { Badge } from "../../../../components/ui";
import { shortName } from "../../../../lib/notifications";
import { whatsappLink } from "../../../../lib/appointments";
import { requireClient } from "../../../../lib/auth/session";
import { fmt } from "../../../../lib/dashboard";
import { assignChoices } from "../../../../lib/assign";
import { listTeam } from "../../../../lib/team";
import {
  allowedStatuses, categoryOptions, describeTicketEvent, notificationOutcome, PRIORITIES, PRIORITY_LABELS, priorityOf, TICKET_LABELS, TICKET_TONES, ticketRef, type TicketStatus,
} from "../../../../lib/tickets";
import { parseWorkflowSettings } from "../../../../lib/workflow-settings";
import Notice from "../../Notice";
import { addTicketNote, deleteTicket, updateTicket } from "../actions";

type Note = { id: string; author_label: string | null; body: string; created_at: string };
type Event = { id: string; kind: string; detail: Record<string, unknown> | null; actor_label: string | null; created_at: string };

// One ticket: its properties on the left (editable in place), the problem and its activity in the middle, the customer on the right. Reads of the new notes and activity are separate, so a database that has not had the
// latest migration still shows the ticket.
const SHOWN_NOTES = 3;
const SHOWN_EVENTS = 5; // the page shows the latest few and folds the rest away, so a busy ticket never makes it endless

export default async function TicketDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ notice?: string }> }) {
  const { id } = await params;
  const { notice } = await searchParams;
  const { db, clientId, user } = await requireClient();
  const zone = await requireZone();
  const { data: t } = await db.from("tickets").select("*").eq("id", id).maybeSingle();
  if (!t) notFound(); // also what another business's id looks like: RLS returns nothing

  const [{ data: contact }, notesRes, eventsRes, { data: biz }, team] = await Promise.all([
    db.from("contacts").select("id, name, phone, email, status").eq("id", t.contact_id).maybeSingle(),
    db.from("ticket_notes").select("id, author_label, body, created_at").eq("ticket_id", id).order("created_at", { ascending: false }).limit(200),
    db.from("ticket_events").select("id, kind, detail, actor_label, created_at").eq("ticket_id", id).order("created_at", { ascending: false }).limit(200),
    db.from("clients").select("workflow_settings").eq("id", clientId).maybeSingle(),
    listTeam(clientId),
  ]);
  const notes = (notesRes.error ? [] : notesRes.data ?? []) as Note[];
  const events = (eventsRes.error ? [] : eventsRes.data ?? []) as Event[];

  // WhatsApp's own report for the messages we told customers about, so "sent" is never shown as "delivered".
  const waIds = events.map((e) => (e.kind === "notification" ? (e.detail?.wa_message_id as string | undefined) : undefined)).filter((x): x is string => Boolean(x));
  const { data: msgs } = waIds.length ? await db.from("messages").select("wa_message_id, status").in("wa_message_id", waIds) : { data: [] };
  const deliveryOf = new Map((msgs ?? []).map((m) => [m.wa_message_id as string, m.status as string]));

  const EVENT_ICON: Record<string, IconName> = { created: "alert", status: "check", priority: "alert", category: "settings", assigned: "users", notification: "send", resolved: "check", closed: "check" };
  // One feed: what happened to the ticket (the "note added" lines are left out because the notes themselves are in the feed) and the notes.
  const feed: ActivityItem[] = [
    ...events.filter((e) => e.kind !== "note").map((e): ActivityItem => {
      const d = e.detail ?? {};
      const outcome = e.kind === "notification" ? notificationOutcome(d, deliveryOf.get(String(d.wa_message_id ?? "")) ?? null) : null;
      return { key: `e-${e.id}`, kind: "update", icon: EVENT_ICON[e.kind] ?? "info", title: describeTicketEvent(e.kind, d), detail: "", at: e.created_at, meta: shortName(e.actor_label) || "Assistant", label: outcome?.label, tone: outcome?.tone };
    }),
    ...notes.map((n): ActivityItem => ({ key: `n-${n.id}`, kind: "note", noteId: n.id, icon: "chat", title: "Note", detail: n.body, at: n.created_at, meta: shortName(n.author_label) || "A team member" })),
    ...(t.internal_notes ? [{ key: "n-earlier", kind: "note", icon: "chat" as IconName, title: "Note", detail: t.internal_notes as string, at: "", meta: "Earlier note (written before notes were dated)" }] : []),
  ].sort((a, b) => (b.at || "").localeCompare(a.at || ""));

  const status = t.status as TicketStatus;
  const priority = priorityOf(t.priority);
  const link = whatsappLink(t.customer_phone);
  // Every current value, so changing one property never touches the others.
  const hidden = { id: t.id, status, priority, category: t.category ?? "", assigned_user_id: (t.assigned_user_id as string | null) ?? "", message: "" };
  const categories = categoryOptions(parseWorkflowSettings(biz?.workflow_settings).support.categories, t.category);
  const assignedLabel = shortName(team.find((m) => m.id === t.assigned_user_id)?.label) || null;
  // A person who has since left the business is still shown by name once, rather than silently dropped.
  const assigneeOptions = t.assigned_user_id && !assignedLabel ? [...team, { id: t.assigned_user_id as string, label: "Former team member" }] : team;

  return (
    <>
      <Link href="/dashboard/tickets" className="rec-back"><Icon name="back" size={14} /> All tickets</Link>
      <header className="card rec-head">
        <span className="rec-ico rec-ticket rec-big" aria-hidden="true"><Icon name="alert" size={24} /></span>
        <div className="rec-who">
          <h1>{ticketRef(t.id)}: {t.subject}</h1>
          <p className="muted">Raised {fmt(t.created_at, zone)}</p>
          <div className="row" style={{ marginTop: 8 }}>
            <Badge tone={TICKET_TONES[status]}>{TICKET_LABELS[status]}</Badge>
            {priority === "high" ? <Badge tone="danger">High priority</Badge> : <Badge>{PRIORITY_LABELS[priority]} priority</Badge>}
            {t.category && <Badge tone="brand">{t.category}</Badge>}
          </div>
        </div>
        <div className="row">
          {link && <a className="btn btn-secondary" href={link} target="_blank" rel="noopener noreferrer">Message on WhatsApp</a>}
          <ConfirmForm action={deleteTicket} message="Delete this ticket permanently? This cannot be undone."><input type="hidden" name="id" value={t.id} /><SubmitButton variant="danger" pendingText="Deleting...">Delete</SubmitButton></ConfirmForm>
        </div>
      </header>
      <Notice code={notice} />

      <div className="rec-cols">
        <aside className="rec-col" aria-label="About this ticket">
          <details className="card rec-card" open>
            <summary>About this ticket</summary>
            <div className="rec-body">
              <InlineProp label="Status" action={updateTicket} hidden={hidden} alwaysConfirm
                display={<Badge tone={TICKET_TONES[status]}>{TICKET_LABELS[status]}</Badge>}
                controls={[
                  { name: "status", kind: "select", value: status, options: allowedStatuses(status).map((x) => ({ value: x, label: TICKET_LABELS[x] })) },
                  { name: "notify", kind: "checkbox", value: "", label: "Notify customer about this status update" },
                  { name: "message", kind: "text", value: "", label: "Message to the customer (optional)", placeholder: "Optional message to the customer", maxLength: 1000 },
                ]} />
              <InlineProp label="Priority" action={updateTicket} hidden={hidden} display={PRIORITY_LABELS[priority]}
                controls={[{ name: "priority", kind: "select", value: priority, options: PRIORITIES.map((x) => ({ value: x, label: PRIORITY_LABELS[x] })) }]} />
              <InlineProp label="Category" action={updateTicket} hidden={hidden} display={t.category ?? <span className="muted">Not set</span>}
                controls={[{ name: "category", kind: "select", value: t.category ?? "", options: [{ value: "", label: "Not set" }, ...categories.map((c) => ({ value: c, label: c }))] }]} />
              <InlineProp label="Assigned to" action={updateTicket} hidden={hidden} emptyText="Click to assign"
                display={assignedLabel ?? (t.assigned_user_id ? "Former team member" : (t.assigned_to as string | null)) ?? undefined}
                controls={[{ name: "assignee_email", kind: "select", value: t.assigned_user_id === user.id ? (user.email ?? "") : (t.assigned_to as string | null) ?? "", options: assignChoices(user.email, t.assigned_user_id === user.id ? (user.email ?? "") : (t.assigned_to as string | null) ?? "") }]} />
              <div className="rec-prop"><small>Raised</small><span>{fmt(t.created_at, zone)}</span></div>
              {t.resolved_at && <div className="rec-prop"><small>Resolved</small><span>{fmt(t.resolved_at, zone)}</span></div>}
              <p className="hint" style={{ marginBottom: 0 }}>Click a value to change it. Nothing is sent to the customer unless you tick &ldquo;Notify customer&rdquo; when changing the status.</p>
            </div>
          </details>
        </aside>

        <main className="rec-col">
          <section className="card">
            <h2 className="rec-title">Description</h2>
            <div className="rec-body">
              <InlineProp label="What happened" action={updateTicket} hidden={hidden} alwaysConfirm display={<span style={{ whiteSpace: "pre-wrap" }}>{t.description}</span>}
                controls={[{ name: "description", kind: "textarea", value: t.description as string, required: true, maxLength: 2000 }]} />
              {t.reference_info && <div className="rec-prop"><small>Reference given</small><span>{t.reference_info}</span></div>}
            </div>
          </section>
          <section className="card">
            <h2 className="rec-title">Activities</h2>
            <div className="rec-body">
              <ActivityList items={feed} noteAction={addTicketNote} editAction={editNote} noteKind="ticket" recordId={t.id} kinds={[{ id: "note", label: "Notes" }, { id: "update", label: "Updates" }]} empty="Nothing has happened to this ticket yet." />
            </div>
          </section>
        </main>

        <aside className="rec-col" aria-label="Customer">
          <CustomerCard contact={contact} conversationId={t.conversation_id} fallback={{ name: t.customer_name, phone: t.customer_phone }} />
        </aside>
      </div>
    </>
  );
}
