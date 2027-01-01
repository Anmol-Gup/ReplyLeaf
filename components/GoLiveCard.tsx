import SubmitButton from "./SubmitButton";
import { Card } from "./ui";
import type { GoLiveStep } from "../lib/go-live";
import { markGoLiveStep } from "../app/dashboard/actions";

export default function GoLiveCard({ steps }: { steps: GoLiveStep[] }) {
  if (steps.length === 0) return null;
  return (
    <div id="go-live" style={{ marginBottom: 16 }}>
      <Card title="Before you go live" description="Replyleaf can't check these for you. Mark each one when you have done it.">
        <div className="stack">
          {steps.map((s) => (
            <div key={s.id} className="spread">
              <div><b>{s.title}</b><br /><span className="muted">{s.detail}</span><br /><a href={s.href} target="_blank" rel="noopener noreferrer">{s.linkText}</a>
                <details style={{ marginTop: 6 }}>
                  <summary>Show steps</summary>
                  <ol style={{ margin: "6px 0", paddingLeft: 20 }}>{s.steps.map((t) => <li key={t}>{t}</li>)}</ol>
                  <a href={s.guide} target="_blank" rel="noopener">Read this in the setup guide</a>
                </details>
              </div>
              <form action={markGoLiveStep}>
                <input type="hidden" name="step" value={s.id} />
                <SubmitButton small variant="secondary" pendingText="Saving...">Mark done</SubmitButton>
              </form>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
