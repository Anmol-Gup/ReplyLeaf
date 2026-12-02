import type { Metadata } from "next";
import Link from "next/link";
import Icon, { type IconName } from "../components/Icon";
import Logo from "../components/Logo";
import ChatPreview from "../components/landing/ChatPreview";
import LandingMenu from "../components/landing/LandingMenu";
import { FAQS } from "../lib/faq";
import { LEGAL_NAME, PRODUCT_NAME, privacyUrl, supportEmail, termsUrl } from "../lib/brand";
import { signupMode } from "../lib/signup";
import { siteUrl } from "../lib/site";
import "./landing.css";

export const metadata: Metadata = { alternates: { canonical: "/" } };

// Reads SIGNUP_MODE and the legal/support env vars, so it must be rendered per request, not frozen at build time.
export const dynamic = "force-dynamic";

// Every claim on this page must describe something the app does today. There is no calendar connection, so never
// promise live availability or automatic bookings: appointments are REQUESTS that the owner confirms.
const NAV_LINKS = [
  { href: "#demo", label: "Demo" },
  { href: "#features", label: "Features" },
  { href: "#how-it-works", label: "How it works" },
  { href: "#use-cases", label: "Use cases" },
  { href: "#faq", label: "FAQ" },
];

const FEATURES: { icon: IconName; label: string; title: string; text: string }[] = [
  { icon: "book", label: "AI customer support", title: "Answers from your business knowledge", text: "Give customers instant answers using your own documents, FAQs and business information. If the answer isn't there, it says it will check with your team." },
  { icon: "users", label: "Lead capture", title: "Never miss a potential customer", text: "When someone asks about a project or service, Replyleaf collects what they need, shows them a summary to confirm, and saves it as a lead with a project brief you can copy." },
  { icon: "calendar", label: "Appointment requests", title: "Make appointment requests effortless", text: "Replyleaf collects the preferred date and time, notifies your team, and you confirm, reject or reschedule from your dashboard. Have a booking link? It shares that instead." },
  { icon: "shield", label: "Human handoff", title: "Stay in control of every conversation", text: "When a customer needs a person, the assistant steps aside and your team is emailed with a short summary. Take over and reply, then hand the chat back when you're done." },
  { icon: "alert", label: "Tickets", title: "Track every customer problem", text: "When something goes wrong, like a missing order, the assistant logs it as a ticket with the details. Move it from open to resolved and keep private notes on it." },
  { icon: "chat", label: "Contacts and notes", title: "One page per customer", text: "See a customer's chats, leads, appointments and tickets together, with a timeline and dated private notes you can edit. Your customers never see them." },
];

const STEPS = [
  { title: "Connect your WhatsApp Business account", text: "Sign in and connect your number through Meta's secure sign-up. It takes a few minutes." },
  { title: "Add your business information", text: "Upload up to 5 documents (PDF, Word, text or Markdown) or type in what customers ask about, then choose how the assistant should help." },
  { title: "Let Replyleaf handle the conversations", text: "It replies to customers, collects enquiries and appointment requests, and hands over to your team when a person is needed." },
];

const USE_CASES = [
  { title: "Digital marketing agencies", text: "Capture project enquiries with budget and timeline, and get an email for each new lead." },
  { title: "Clinics", text: "Answer common questions and collect appointment requests for your team to confirm." },
  { title: "Real estate businesses", text: "Capture buyer and renter enquiries, and hand serious ones to an agent." },
  { title: "Coaching institutes", text: "Reply to course, schedule and fee questions, and collect enquiries from interested students." },
  { title: "E-commerce businesses", text: "Answer shipping and returns questions, and log problems like a missing order as tickets." },
  { title: "Professional service providers", text: "Handle first questions, collect enquiries and appointment requests, and pass them to the right person." },
];

const CONTROL_POINTS = [
  "See every conversation as it happens in your dashboard.",
  "Confirm, reject or reschedule appointment requests in one place.",
  "Review each lead with a summary, its requirements and a status you control.",
  "Track customer problems as tickets, from open to resolved.",
  "Take over any chat in one click. The assistant goes quiet while you reply.",
  "Hand the chat back to the assistant when you're finished.",
  "Get an email for new leads and for chats that need a person, with a summary of what the customer wants.",
  "Assign each ticket, appointment or handoff to yourself, so you always know what needs you.",
  "See WhatsApp usage in your dashboard. Meta bills WhatsApp messaging separately to your own account, and Replyleaf shows what you have used against the free allowance.",
];

// Tells search engines what this site is (a business software product). No price is stated: it is not decided yet.
const structuredData = () => JSON.stringify({
  "@context": "https://schema.org",
  "@graph": [
    { "@type": "Organization", name: LEGAL_NAME, url: siteUrl(), logo: `${siteUrl()}/replyleaf/logo.png` },
    { "@type": "SoftwareApplication", name: PRODUCT_NAME, url: siteUrl(), applicationCategory: "BusinessApplication", operatingSystem: "Web",
      description: "A WhatsApp AI assistant for small businesses: answers customer questions from your knowledge, captures leads, collects appointment requests and hands chats to your team." },
    { "@type": "FAQPage", mainEntity: FAQS.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) },
  ],
}).replace(/</g, "\\u003c");

export default function Home() {
  const privacy = privacyUrl();
  const terms = termsUrl();
  const support = supportEmail();
  const open = signupMode() !== "off";
  const ctaHref = open ? "/signup" : "/login";
  const ctaLabel = "Get started";

  return (
    <div className="landing chat-bg lp">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: structuredData() }} />
      <a className="skip-link" href="#main">Skip to content</a>
      <header className="lp-nav">
        <div className="lp-nav-inner">
          <Link href="/" className="lp-brand" aria-label={`${PRODUCT_NAME} home`}><Logo size={34} /> {PRODUCT_NAME}</Link>
          <nav className="lp-links" aria-label="Main">
            {NAV_LINKS.map((l) => <a key={l.href} href={l.href}>{l.label}</a>)}
          </nav>
          <div className="lp-nav-actions">
            <Link className="btn btn-secondary btn-sm lp-signin" href="/login">Sign in</Link>
            <Link className="btn btn-primary btn-sm" href={ctaHref}>{ctaLabel}</Link>
            <LandingMenu links={NAV_LINKS} signInHref="/login" ctaHref={ctaHref} ctaLabel={ctaLabel} />
          </div>
        </div>
      </header>

      <main id="main">
        <section className="lp-hero">
          <div className="lp-hero-copy">
            <p className="lp-eyebrow">WhatsApp AI assistant for small businesses</p>
            <h1>Turn WhatsApp conversations into business growth.</h1>
            <p className="lp-lead">Replyleaf is a WhatsApp AI assistant that helps you turn customer conversations into business growth. It answers customer questions using your business knowledge, captures enquiries, collects appointment requests for you to confirm, and connects customers with your team whenever they need a person.</p>
            <div className="lp-actions">
              <Link className="btn btn-primary lp-btn-lg" href={ctaHref}>Create your account</Link>
              <a className="btn btn-secondary lp-btn-lg" href="#how-it-works">See how it works</a>
            </div>
            <a className="lp-ph-badge" href="https://www.producthunt.com/products/replyleaf?embed=true&utm_source=badge-featured&utm_medium=badge&utm_campaign=badge-replyleaf" target="_blank" rel="noopener noreferrer">
              {/* Product Hunt's own badge image: it is served by Product Hunt, so a plain img is what it expects. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img alt="Replyleaf - WhatsApp AI assistant for small businesses | Product Hunt" width={250} height={54} src="https://api.producthunt.com/widgets/embed-image/v1/featured.svg?post_id=1338926&theme=light&t=1796145118104" />
            </a>
            <p className="lp-fine">No complicated setup. Your customers continue chatting on WhatsApp, in plain text.</p>
          </div>
          <ChatPreview />
        </section>

        <section id="demo" className="lp-section lp-demo" aria-labelledby="lp-demo-title">
          <div className="lp-section-head">
            <p className="lp-eyebrow">Product demo</p>
            <h2 id="lp-demo-title">See Replyleaf in action.</h2>
            <p>From connecting your WhatsApp Business number to answers, handoffs, appointments, tickets and usage, in under a minute and a half.</p>
          </div>
          <div className="lp-video">
            <video controls preload="metadata" playsInline poster="/replyleaf/demo-poster.jpg" aria-label="Replyleaf product demo video">
              <source src="/replyleaf/demo.mp4" type="video/mp4" />
              <track kind="captions" src="/replyleaf/demo.en.vtt" srcLang="en" label="English" default />
              Your browser can&apos;t play this video. <a href="/replyleaf/demo.mp4">Download the demo</a>.
            </video>
          </div>
        </section>

        <section id="features" className="lp-section">
          <div className="lp-section-head">
            <h2>Everything your business needs to manage conversations.</h2>
          </div>
          <div className="lp-features">
            {FEATURES.map((f) => (
              <article key={f.title} className="lp-card">
                <span className="lp-icon"><Icon name={f.icon} size={22} /></span>
                <p className="lp-card-label">{f.label}</p>
                <h3>{f.title}</h3>
                <p>{f.text}</p>
              </article>
            ))}
          </div>
        </section>

        <section id="how-it-works" className="lp-section">
          <div className="lp-section-head">
            <p className="lp-eyebrow">How it works</p>
            <h2>Up and running in three steps.</h2>
          </div>
          <ol className="lp-steps">
            {STEPS.map((s, i) => (
              <li key={s.title} className="lp-step">
                <span className="lp-step-num" aria-hidden="true">{i + 1}</span>
                <h3>{s.title}</h3>
                <p>{s.text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section id="use-cases" className="lp-section">
          <div className="lp-section-head">
            <p className="lp-eyebrow">Use cases</p>
            <h2>Built for businesses that talk to customers all day.</h2>
            <p>Replies come only from the information you provide, so the assistant sticks to what your business knows.</p>
          </div>
          <ul className="lp-cases">
            {USE_CASES.map((u) => (
              <li key={u.title} className="lp-case">
                <h3>{u.title}</h3>
                <p>{u.text}</p>
              </li>
            ))}
          </ul>
        </section>

        <section className="lp-section lp-control">
          <div className="lp-control-copy">
            <p className="lp-eyebrow">Human control</p>
            <h2>You&apos;re always in the loop.</h2>
            <p>Replyleaf helps your team, it doesn&apos;t replace it. Monitor conversations, review your contacts and step in whenever a customer needs you.</p>
          </div>
          <ul className="lp-checks">
            {CONTROL_POINTS.map((p) => (
              <li key={p}><span className="lp-check" aria-hidden="true"><Icon name="check" size={14} /></span>{p}</li>
            ))}
          </ul>
        </section>

        <section id="faq" className="lp-section lp-faq" aria-labelledby="lp-faq-title">
          <div className="lp-section-head">
            <p className="lp-eyebrow">FAQ</p>
            <h2 id="lp-faq-title">Frequently asked questions about Replyleaf.</h2>
          </div>
          <dl className="lp-faq-list">
            {FAQS.map((f) => (
              <div key={f.q} className="lp-faq-item">
                <dt><h3>{f.q}</h3></dt>
                <dd>{f.a}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="lp-cta" aria-labelledby="lp-cta-title">
          <h2 id="lp-cta-title">Your next customer could be one message away.</h2>
          <p>Give your customers faster answers and give your business more time to grow.</p>
          <Link className="btn lp-btn-light lp-btn-lg" href={ctaHref}>Get started with {PRODUCT_NAME}</Link>
        </section>
      </main>

      <footer className="lp-footer">
        <div className="lp-footer-inner">
          <div className="lp-footer-brand">
            <span className="lp-brand lp-brand-light"><Logo size={32} /> {PRODUCT_NAME}</span>
            <p>An AI assistant for your WhatsApp Business conversations.</p>
          </div>
          <nav aria-label="Product" className="lp-footer-col">
            <h2>Product</h2>
            {NAV_LINKS.map((l) => <a key={l.href} href={l.href}>{l.label}</a>)}
          </nav>
          {(support || privacy || terms) && (
            <nav aria-label="Company" className="lp-footer-col">
              <h2>Company</h2>
              {support && <a href={`mailto:${support}`}>Contact</a>}
              {privacy && <a href={privacy} target="_blank" rel="noopener noreferrer">Privacy Policy</a>}
              {terms && <a href={terms} target="_blank" rel="noopener noreferrer">Terms of Service</a>}
            </nav>
          )}
        </div>
        <p className="lp-footer-legal">&copy; {new Date().getFullYear()} {LEGAL_NAME}</p>
      </footer>
    </div>
  );
}
