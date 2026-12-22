import type { Metadata } from "next";
import Link from "next/link";
import Logo from "../../components/Logo";
import { PRODUCT_NAME } from "../../lib/brand";
import { GUIDES } from "../../lib/guides";
import { siteUrl } from "../../lib/site";

const DESCRIPTION = "Plain answers for small businesses on WhatsApp AI assistants: setup, cost, appointment requests, leads and handing chats to a person.";
export const metadata: Metadata = {
  title: "WhatsApp AI Assistant Guides",
  description: DESCRIPTION,
  alternates: { canonical: "/guides" },
  twitter: { card: "summary_large_image", title: "WhatsApp AI Assistant Guides | Replyleaf", description: DESCRIPTION, images: ["/og-image.png"] },
  openGraph: { type: "website", title: "WhatsApp AI Assistant Guides | Replyleaf", description: DESCRIPTION, url: "/guides", images: [{ url: "/og-image.png", width: 1200, height: 630 }] },
};

export default function Guides() {
  const ld = JSON.stringify({
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "CollectionPage", name: "WhatsApp AI assistant guides", url: `${siteUrl()}/guides` },
      { "@type": "BreadcrumbList", itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: `${siteUrl()}/` },
        { "@type": "ListItem", position: 2, name: "Guides", item: `${siteUrl()}/guides` },
      ] },
    ],
  }).replace(/</g, "\\u003c");
  return (
    <div className="landing">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ld }} />
      <header className="landing-nav">
        <Link href="/" className="row" style={{ gap: 10, fontWeight: 700 }}><Logo size={36} /> {PRODUCT_NAME}</Link>
        <Link className="btn btn-secondary btn-sm" href="/login">Sign in</Link>
      </header>
      <main id="main" className="legal">
        <nav aria-label="Breadcrumb" className="muted" style={{ fontSize: "0.85rem" }}><Link href="/">Home</Link> &rsaquo; Guides</nav>
        <h1>Guides for WhatsApp AI assistants</h1>
        <p>Short, practical answers for small businesses that want to reply to customers on WhatsApp faster.</p>
        <ul>{GUIDES.map((g) => <li key={g.slug} style={{ marginBottom: 12 }}><Link href={`/guides/${g.slug}`}><strong>{g.h1}</strong></Link><br />{g.description}</li>)}</ul>
        <p>Looking for setup steps for clients? See the <Link href="/guide">client guide</Link>.</p>
      </main>
    </div>
  );
}
