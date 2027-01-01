// Two things every business has to do outside Replyleaf, which Replyleaf cannot check. The owner ticks them off.
// The ticks are kept on the owner's login (user_metadata), so no database change is needed.
export type GoLiveStep = { id: "meta_payment" | "paid_ai_key"; title: string; detail: string; href: string; linkText: string; steps: string[]; guide: string };

export const GO_LIVE_KEY = "go_live_done";

export function goLiveSteps(o: { ownKey: boolean; provider: "gemini" | "openai" }): GoLiveStep[] {
  const steps: GoLiveStep[] = [{
    id: "meta_payment", title: "Add a payment method in Meta",
    detail: "Without one, replies stop after the free messages for the month are used.",
    href: "https://business.facebook.com/latest/billing_hub/payment_methods", linkText: "Add a payment method", guide: "/guide.html#meta-payment",
    steps: [
      "Sign in with the account that owns your WhatsApp Business account.",
      "On the Payment methods page, choose your WhatsApp account under Select account.",
      "Press Add payment method, enter your card and save.",
      "Open WhatsApp Manager and check that the missing payment method warning is gone.",
    ],
  }];
  if (o.ownKey) steps.push(o.provider === "gemini"
    ? { id: "paid_ai_key", title: "Turn on billing for your AI key (Gemini)", detail: "On the free tier, Google can use your customers' messages to improve its products.", href: "https://aistudio.google.com/apikey", linkText: "Open Google AI Studio", guide: "/guide.html#paid-key", steps: [
      "Sign in with the Google account that made your key.",
      "Find your key and choose the option to set up billing for its project.",
      "Add a billing account and a payment card in Google Cloud.",
      "Check that the project no longer shows as free tier. Your key stays the same.",
      "Prefer OpenAI? Choose OpenAI and save your OpenAI key in Settings, AI, and this step changes to match.",
    ] }
    : { id: "paid_ai_key", title: "Add billing for your AI key (OpenAI)", detail: "The assistant cannot reply without it.", href: "https://platform.openai.com/settings/organization/billing/overview", linkText: "Open OpenAI billing", guide: "/guide.html#paid-key", steps: [
      "Sign in to the account that made your key.",
      "Add a payment method and some credit.",
      "Prefer Gemini? Choose Gemini and save your Gemini key in Settings, AI, and this step changes to match.",
    ] });
  return steps;
}

export const doneSteps = (metadata: Record<string, unknown> | null | undefined): string[] => {
  const v = metadata?.[GO_LIVE_KEY];
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
};
