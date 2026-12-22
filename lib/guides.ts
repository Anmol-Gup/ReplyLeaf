// Help articles for the public /guides section. Each one answers a question a small business asks before using a WhatsApp AI assistant.
// Facts must match lib/faq.ts: Replyleaf is in beta and free for now (no price is stated), appointments are requests the owner
// confirms (no calendar connection), WhatsApp (Meta) and the AI provider bill separately. No invented numbers, prices or reviews.
// `answer` must be 40-60 words and `title` at most 49 characters (the site adds " | Replyleaf"): tests/guides.test.ts checks both.

export type GuideSection = { h2: string; p?: string[]; ul?: string[]; ol?: string[] };
export type Guide = {
  slug: string;
  title: string;
  description: string;
  h1: string;
  published: string;
  modified: string;
  answer: string;
  sections: GuideSection[];
  faq: { q: string; a: string }[];
  related: string[];
};

export const GUIDES: Guide[] = [
  {
    slug: "how-to-set-up-a-whatsapp-ai-assistant",
    title: "How to Set Up a WhatsApp AI Assistant",
    description: "The steps for a small business to set up a WhatsApp AI assistant: connect a number, add your business information, and switch on what it should do.",
    h1: "How do I set up a WhatsApp AI assistant for my business?",
    published: "2026-12-22",
    modified: "2026-12-22",
    answer: "Connect your WhatsApp Business number through Meta's sign-up, add your business information as documents or text, add your own AI key, and switch on what the assistant should do. From then on it replies to customers on WhatsApp, and you follow every chat in one dashboard.",
    sections: [
      { h2: "The steps", ol: [
        "Create your account and connect your WhatsApp Business number through Meta's secure sign-up.",
        "Add your business information: documents, price lists, opening hours and the answers you give most often.",
        "Add your own Google Gemini or OpenAI key in Settings. The AI provider bills you directly.",
        "Switch on what you want: answering questions, capturing leads, collecting appointment requests, logging support tickets.",
        "Send a few test messages from another phone and check the answers before customers see them.",
      ] },
      { h2: "What to put in your business information", p: ["The assistant answers from what you give it, so it is only as good as your information. Include what you sell, how to order or book, your hours, delivery or service areas, and what you do not do. If an answer is not there, the assistant says it will check with your team."] },
      { h2: "What you will see afterwards", p: ["The dashboard shows conversations, contacts, leads, appointment requests, tickets and chats that need a person. You can take over any chat, reply yourself and hand it back."] },
    ],
    faq: [
      { q: "Do I need a technical person to set it up?", a: "No. You connect your number through Meta's sign-up and add your information as documents or text. A technical person is not required for the basic setup." },
      { q: "Should I test before customers use it?", a: "Yes. Send questions from another phone, including ones the assistant should not answer, and improve your business information where the replies are weak." },
    ],
    related: ["whatsapp-ai-assistant-cost", "use-whatsapp-business-app-with-ai-assistant"],
  },
  {
    slug: "whatsapp-ai-assistant-cost",
    title: "WhatsApp AI Assistant Cost for Small Business",
    description: "What a WhatsApp AI assistant costs a small business: the assistant itself, the AI provider, and Meta's WhatsApp messaging charges, and who bills each one.",
    h1: "How much does a WhatsApp AI assistant cost a small business?",
    published: "2026-12-22",
    modified: "2026-12-22",
    answer: "There are three separate costs: the assistant software, the AI provider you use on your own key, and WhatsApp messaging charged by Meta after any free allowance. Replyleaf is in beta and free for now, and its price will be announced before any charge starts.",
    sections: [
      { h2: "The three costs", ol: [
        "The assistant software. Replyleaf is in beta and free for now. The price and how to pay will be announced before any charge starts.",
        "The AI provider. You add your own Google Gemini or OpenAI key, and that provider bills you directly for what you use. Replyleaf shows your usage.",
        "WhatsApp messaging. Meta charges for messages after any free allowance, through your own WhatsApp Business account.",
      ] },
      { h2: "Why they are kept separate", p: ["Each bill comes from a different company, so nothing is folded into a single price. That also means you can see exactly where the money goes."] },
      { h2: "How to estimate your WhatsApp cost", p: ["Meta's rates depend on the country and change over time, so check Meta's current rate card for your market. Replyleaf shows an estimate of WhatsApp usage in your dashboard, but Meta's bill is the source of truth."] },
    ],
    faq: [
      { q: "Is Replyleaf free?", a: "Replyleaf is in beta and free for now. The price will be announced before any charge starts." },
      { q: "Who do I pay for the AI?", a: "You pay your AI provider (Google Gemini or OpenAI) directly, using your own key." },
    ],
    related: ["how-to-set-up-a-whatsapp-ai-assistant", "use-whatsapp-business-app-with-ai-assistant"],
  },
  {
    slug: "use-whatsapp-business-app-with-ai-assistant",
    title: "WhatsApp Business App With an AI Assistant",
    description: "Can you keep using the WhatsApp Business app after connecting an AI assistant? How a shared number works and when a separate number is simpler.",
    h1: "Can I keep using the WhatsApp Business app with an AI assistant?",
    published: "2026-12-22",
    modified: "2026-12-22",
    answer: "Yes, if your number is in a recent version of the WhatsApp Business app, you can connect it and keep using the app. When you reply yourself from your phone, the assistant steps aside for that chat. A separate number used only for your business is the simplest option.",
    sections: [
      { h2: "Using one number for both", p: ["You connect the number through Meta's sign-up and the WhatsApp Business app can stay in use on your phone. The assistant answers new messages, and when you type a reply yourself in the app, it steps aside for that conversation."] },
      { h2: "When a separate number is simpler", p: ["If you do not want to think about who is replying, use a number only for your business and let the assistant handle first replies. You can still take over any chat from the dashboard."] },
      { h2: "Taking over and handing back", ul: [
        "Take over any chat from the dashboard and reply yourself.",
        "Hand the chat back to the assistant when you are done.",
        "When a customer asks for a person, the assistant steps aside and emails you.",
      ] },
    ],
    faq: [
      { q: "Will customers know they are talking to an AI?", a: "Tell your customers in your business information or greeting if you want them to know. Replyleaf does not hide that an assistant replies." },
      { q: "What happens to messages I type in the WhatsApp Business app?", a: "They are not sent through Replyleaf, so they do not count in Replyleaf's WhatsApp usage estimate." },
    ],
    related: ["whatsapp-ai-human-handoff", "how-to-set-up-a-whatsapp-ai-assistant"],
  },
  {
    slug: "whatsapp-appointment-requests",
    title: "Handle Appointment Requests on WhatsApp",
    description: "How a WhatsApp AI assistant collects appointment requests for the owner to confirm, and why it never says a time is free or booked.",
    h1: "How do I handle appointment requests on WhatsApp?",
    published: "2026-12-22",
    modified: "2026-12-22",
    answer: "Let the assistant collect each request: what it is for, the preferred date and time, and the customer's name. You then confirm, reschedule or decline it. Replyleaf is not connected to a calendar, so the assistant never says that a time is free or booked.",
    sections: [
      { h2: "What the assistant collects", ul: ["What the appointment is for.", "The preferred date and time.", "The customer's name."] },
      { h2: "What you do", p: ["Each request appears in your dashboard. You confirm, reschedule or decline it, and you can assign it to yourself or a team member so it does not get lost."] },
      { h2: "Why it does not book by itself", p: ["Without a calendar connection the assistant cannot know whether a time is free. It therefore treats every appointment as a request, which avoids double bookings and promises you cannot keep."] },
    ],
    faq: [
      { q: "Does Replyleaf connect to my calendar?", a: "No. There is no calendar connection. Appointments are requests that you confirm." },
      { q: "Do I get notified about new requests?", a: "Yes. You get an email for new leads and for chats that need a person, with a summary of what the customer wants." },
    ],
    related: ["capture-leads-on-whatsapp", "whatsapp-ai-human-handoff"],
  },
  {
    slug: "capture-leads-on-whatsapp",
    title: "How to Capture Leads on WhatsApp",
    description: "How a small business can capture enquiries from WhatsApp conversations as leads, and follow them up from one dashboard.",
    h1: "How do I capture leads from WhatsApp conversations?",
    published: "2026-12-22",
    modified: "2026-12-22",
    answer: "Let an assistant answer first and ask for the details you need, such as the customer's name and what they want. Replyleaf captures these enquiries as leads in one dashboard, emails you with a summary, and lets you assign each lead so someone follows up.",
    sections: [
      { h2: "Why WhatsApp enquiries get lost", p: ["Customers message at any hour, and replies can come late or not at all. A first reply that arrives straight away and asks the right questions keeps the enquiry alive until you can respond."] },
      { h2: "What a good lead needs", ul: ["Who the customer is.", "What they are asking for.", "How and when you should follow up."] },
      { h2: "Following up", p: ["Each lead shows the conversation and a summary of what the customer wants. You can assign leads to yourself, take over the chat and reply personally."] },
    ],
    faq: [
      { q: "Where do I see my leads?", a: "In the Replyleaf dashboard, alongside conversations, contacts, appointment requests and tickets." },
      { q: "Can I reply to a lead myself?", a: "Yes. You can take over any chat from the dashboard, reply yourself and hand it back to the assistant." },
    ],
    related: ["whatsapp-appointment-requests", "whatsapp-ai-human-handoff"],
  },
  {
    slug: "whatsapp-ai-human-handoff",
    title: "When an AI Should Hand a WhatsApp Chat to You",
    description: "When a WhatsApp AI assistant should step aside for a person, and how handoff, take over and hand back work in Replyleaf.",
    h1: "When should an AI assistant hand a WhatsApp chat to a person?",
    published: "2026-12-22",
    modified: "2026-12-22",
    answer: "It should hand over whenever a customer asks for a person, and whenever the answer is not in your business information. In Replyleaf the assistant then steps aside for that chat and emails you, and you can take over from the dashboard and hand the chat back later.",
    sections: [
      { h2: "Good reasons to hand over", ul: ["The customer asks for a person.", "The question is not in your business information.", "A complaint or a sensitive request.", "A decision only you can make, such as a price exception."] },
      { h2: "What happens in Replyleaf", ol: ["The assistant steps aside for that chat.", "You get an email with a summary of what the customer wants.", "You take over in the dashboard and reply.", "When you are done, you hand the chat back to the assistant."] },
      { h2: "Keeping answers honest", p: ["If an answer is not in your business information, the assistant says it will check with your team rather than guessing. Adding the missing answer to your information means it can answer next time."] },
    ],
    faq: [
      { q: "Can I take over any conversation?", a: "Yes. You can take over any chat from the dashboard, reply yourself and hand it back to the assistant when you are done." },
      { q: "Does the assistant guess when it does not know?", a: "No. If the answer is not in your business information, it says it will check with your team." },
    ],
    related: ["use-whatsapp-business-app-with-ai-assistant", "capture-leads-on-whatsapp"],
  },
];

export const guideBySlug = (slug: string) => GUIDES.find((g) => g.slug === slug);

// Where each article's full, step-by-step version lives in the client guide (public/guide.html, served at /guide).
export const CLIENT_GUIDE_SECTION: Record<string, { hash: string; label: string }> = {
  "how-to-set-up-a-whatsapp-ai-assistant": { hash: "checklist", label: "the setup checklist" },
  "whatsapp-ai-assistant-cost": { hash: "costs", label: "the three separate costs" },
  "use-whatsapp-business-app-with-ai-assistant": { hash: "number", label: "choosing your WhatsApp number" },
  "whatsapp-appointment-requests": { hash: "requests", label: "appointments, tickets and leads" },
  "capture-leads-on-whatsapp": { hash: "requests", label: "appointments, tickets and leads" },
  "whatsapp-ai-human-handoff": { hash: "daily", label: "day-to-day use, including taking over chats" },
};
