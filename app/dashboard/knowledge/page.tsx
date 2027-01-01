import ConfirmForm from "../../../components/ConfirmForm";
import SubmitButton from "../../../components/SubmitButton";
import TryAssistant from "../../../components/TryAssistant";
import { Alert, Card, EmptyState, PageHeader } from "../../../components/ui";
import { requireZone } from "../../../lib/auth/zone";
import { requireClient } from "../../../lib/auth/session";
import { BACKUP_TITLE, EXAMPLE_FILE } from "../../../lib/business-info";
import { MAX_UPLOAD_BYTES } from "../../../lib/kb/extract";
import { fmtDay } from "../../../lib/dashboard";
import Notice from "../Notice";
import { addAnswer, dismissQuestion, uploadInfo } from "../actions";

export const maxDuration = 60; // the test question waits for the AI provider

export default async function AboutBusiness({ searchParams }: { searchParams: Promise<{ notice?: string; why?: string }> }) {
  const { notice, why } = await searchParams;
  const { db, clientId } = await requireClient();
  const zone = await requireZone();
  const [{ data: client }, { data: docs }, { data: backup }, { data: questions }] = await Promise.all([
    db.from("clients").select("kb_text").eq("id", clientId).single(),
    db.from("kb_documents").select("id, title").eq("status", "active").order("updated_at").limit(20),
    db.from("kb_documents").select("updated_at").eq("status", "archived").eq("title", BACKUP_TITLE).limit(1),
    db.from("unanswered_questions").select("id, question, created_at").eq("status", "open").order("created_at", { ascending: false }).limit(50),
  ]);
  const text = client?.kb_text?.trim() ?? "";
  const older = docs ?? [];
  const has = Boolean(text) || older.length > 0;

  return (
    <>
      <PageHeader title="About your business" description="Your assistant answers only from this. If something is missing, it tells the customer your team will check." />
      <Notice code={notice} why={why} />

      {(questions ?? []).length > 0 && (
        <Card title="Questions it couldn't answer" description="Type the answer and it is added to your information.">
          <div className="stack">
            {(questions ?? []).map((q) => (
              <div key={q.id} className="stack-sm">
                <p><b>{q.question}</b> <span className="muted">{fmtDay(q.created_at, zone)}</span></p>
                <form action={addAnswer} className="row">
                  <input type="hidden" name="id" value={q.id} />
                  <input name="answer" required maxLength={1000} placeholder="Your answer" aria-label={`Answer to: ${q.question}`} style={{ flex: 1, minWidth: 220 }} />
                  <SubmitButton small pendingText="Saving...">Save answer</SubmitButton>
                </form>
                <form action={dismissQuestion}><input type="hidden" name="id" value={q.id} /><SubmitButton small variant="secondary" pendingText="...">Dismiss</SubmitButton></form>
              </div>
            ))}
          </div>
        </Card>
      )}

      <Card title={has ? "Replace your file" : "Upload your file"}
        description="One file with all your details: what you sell, prices, timings, address, contact and common questions. A new file replaces the old information, and you check it before it is saved.">
        <div className="stack">
          <p><a href={EXAMPLE_FILE} download>Download the example file</a> and type over it with your own details.</p>
          {has
            ? <ConfirmForm action={uploadInfo} message="Upload this file? Nothing changes until you check it and press Save.">
                <FileFields />
              </ConfirmForm>
            : <form action={uploadInfo}><FileFields /></form>}
          <p className="muted">PDF (typed, not a scanned photo), Word (.docx) or text, up to {MAX_UPLOAD_BYTES / (1024 * 1024)} MB.</p>
        </div>
      </Card>

      <Card title="What your assistant knows now">
        {!has ? <EmptyState icon="book" title="Nothing yet">Upload your file to get started.</EmptyState> : (
          <div className="stack">
            {older.length > 0 && (
              <Alert kind="warn">You also have information added earlier ({older.map((d) => d.title).join(", ")}). It is still used. Download everything below, check it, and upload it as your one file.</Alert>
            )}
            {text && <pre style={{ whiteSpace: "pre-wrap", maxHeight: 360, overflow: "auto", font: "inherit", margin: 0 }}>{text}</pre>}
            <div className="row">
              <a className="btn btn-secondary btn-sm" href="/dashboard/knowledge/download">Download</a>
              {(backup ?? []).length > 0 && <a className="btn btn-ghost btn-sm" href="/dashboard/knowledge/download?previous=1">Download the previous version</a>}
            </div>
          </div>
        )}
      </Card>

      {has && <TryAssistant />}
    </>
  );
}

function FileFields() {
  return (
    <div className="row">
      <input type="file" name="file" required accept=".pdf,.docx,.txt,.md,.markdown" aria-label="Your business file" />
      <SubmitButton pendingText="Reading...">Upload</SubmitButton>
    </div>
  );
}
