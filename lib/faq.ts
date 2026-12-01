// Questions customers and AI assistants ask about Replyleaf. Shown on the landing page and published as FAQPage structured data,
// so every answer must describe what the product does today. There is no calendar connection, the price is not decided
// (beta, free for now), and the assistant never books anything by itself.
export const FAQS: { q: string; a: string }[] = [
  { q: "What is Replyleaf?",
    a: "Replyleaf is a WhatsApp AI assistant for small businesses. It replies to customer questions using your own business information, captures enquiries as leads, collects appointment requests for you to confirm, logs support problems as tickets, and hands the chat to you when a customer needs a person." },
  { q: "How does Replyleaf work?",
    a: "You connect your WhatsApp Business number through Meta's secure sign-up, add your business information as documents or text, and switch on what you want the assistant to do. From then on it answers customers on WhatsApp, and you follow every conversation, lead, appointment request and ticket in one dashboard." },
  { q: "Can I keep using the WhatsApp Business app?",
    a: "Yes, if your number is in the WhatsApp Business app (a recent version) you can connect it and keep using the app. When you reply yourself from your phone, the assistant steps aside for that chat. A separate number used only for your business is the simplest option." },
  { q: "How much does Replyleaf cost?",
    a: "Replyleaf is in beta and free for now. The price and how to pay will be announced before any charge starts. Separately, WhatsApp (Meta) charges for messages after any free allowance, and your AI provider charges for the AI you use on your own key." },
  { q: "Do I need my own AI key?",
    a: "Yes. You add your own Google Gemini or OpenAI key in Settings. The AI provider bills you directly, Replyleaf shows your usage, and the key is stored encrypted." },
  { q: "Does Replyleaf book appointments?",
    a: "It collects appointment requests: what the appointment is for, the preferred date and time, and the customer's name. You confirm, reschedule or decline each one. Replyleaf is not connected to a calendar, so the assistant never says that a time is free or booked." },
  { q: "Can I take over a conversation?",
    a: "Yes. You can take over any chat from the dashboard, reply yourself, and hand it back to the assistant when you are done. When a customer asks for a person, the assistant steps aside for that chat and emails you." },
  { q: "Which languages does the assistant reply in?",
    a: "It replies in the language the customer writes in, for example English or Hindi. How well it writes depends on the AI model you choose." },
  { q: "Is my customers' data safe?",
    a: "Each business can only see its own data. WhatsApp access tokens and AI keys are stored encrypted, connections use HTTPS, and customer messages are not used to train AI models. You can delete a customer's data from their contact page. See the Privacy Policy for details." },
];
