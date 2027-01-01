"use client";

import { useActionState } from "react";
import { askAssistant, type TryState } from "../app/dashboard/knowledge/try";
import SubmitButton from "./SubmitButton";
import { Alert, Card } from "./ui";

export default function TryAssistant() {
  const [state, action] = useActionState<TryState, FormData>(askAssistant, {});
  return (
    <Card title="Try your assistant" description="Ask what a customer would ask. Nothing is sent on WhatsApp or saved. It uses your AI key like a real reply.">
      <form action={action} className="row">
        <input name="question" required maxLength={500} defaultValue={state.question} placeholder="What are your timings?" aria-label="Test question" style={{ flex: 1, minWidth: 220 }} />
        <SubmitButton pendingText="Asking...">Ask</SubmitButton>
      </form>
      <div role="status" style={{ marginTop: 12 }}>
        {state.error && <Alert kind="error">{state.error}</Alert>}
        {state.reply && <>
          <p style={{ whiteSpace: "pre-wrap" }}><b>Assistant:</b> {state.reply}</p>
          {state.answered === false && <p className="hint">It could not answer from your information. Add the answer to your file.</p>}
        </>}
      </div>
    </Card>
  );
}
