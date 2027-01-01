import { setAutoReply } from "../app/dashboard/actions";
import SubmitButton from "./SubmitButton";

export default function AutoReplySwitch({ contactId, off, conversationId }: { contactId: string; off: boolean; conversationId?: string }) {
  return (
    <form action={setAutoReply}>
      <input type="hidden" name="id" value={contactId} />
      <input type="hidden" name="off" value={off ? "no" : "yes"} />
      {conversationId && <input type="hidden" name="conversation" value={conversationId} />}
      <SubmitButton variant="secondary" pendingText="Saving...">{off ? "Allow assistant replies" : "Don't auto-reply"}</SubmitButton>
    </form>
  );
}
