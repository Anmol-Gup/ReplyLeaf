import { notFound } from "next/navigation";
import CountedTextarea from "../../../../../components/CountedTextarea";
import SubmitButton from "../../../../../components/SubmitButton";
import { Alert, Card, PageHeader } from "../../../../../components/ui";
import { requireClient } from "../../../../../lib/auth/session";
import { MAX_INFO_CHARS, missingDetails } from "../../../../../lib/business-info";
import Notice from "../../../Notice";
import { discardInfo, saveInfo } from "../../../actions";

export default async function Review({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ notice?: string }> }) {
  const { id } = await params;
  const { notice } = await searchParams;
  const { db } = await requireClient();
  const { data: doc } = await db.from("kb_documents").select("content, filename").eq("id", id).eq("status", "draft").maybeSingle();
  if (!doc) notFound();
  const missing = missingDetails(doc.content);

  return (
    <>
      <PageHeader title="Check your information" description={`This is what we read from ${doc.filename ?? "your file"}.`} />
      <Notice code={notice} />
      {missing.length > 0 && <Alert kind="warn">We couldn&apos;t find: {missing.join(", ")}. Add it below if customers are likely to ask.</Alert>}
      <Card title="Does this look right?">
        <form action={saveInfo} className="stack">
          <input type="hidden" name="id" value={id} />
          <CountedTextarea name="content" label="Your information" max={MAX_INFO_CHARS} minHeight={360} defaultValue={doc.content} required />
          <div><SubmitButton pendingText="Saving...">Save</SubmitButton></div>
        </form>
        <form action={discardInfo} style={{ marginTop: 12 }}>
          <input type="hidden" name="id" value={id} />
          <SubmitButton variant="secondary" pendingText="Discarding...">Cancel</SubmitButton>
        </form>
      </Card>
    </>
  );
}
