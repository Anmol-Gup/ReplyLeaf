import Link from "next/link";
import Logo from "./Logo";
import CompanyLine from "./CompanyLine";
import { PRODUCT_NAME, LEGAL_NAME } from "../lib/brand";
import { CLIENT_GUIDE_SECTION, GUIDES, type Guide } from "../lib/guides";
import { siteUrl } from "../lib/site";

const longDate = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

// A readable help article: the question as the H1, a short direct answer first, then the details, a short FAQ and related guides.
export default function GuidePage({ guide }: { guide: Guide }) {
  const url = `${siteUrl()}/guides/${guide.slug}`;
  const org = { "@id": `${siteUrl()}/#organization` };
  const ld = JSON.stringify({
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "Organization", "@id": `${siteUrl()}/#organization`, name: LEGAL_NAME, url: siteUrl() },
      { "@type": "Article", headline: guide.h1, description: guide.description, datePublished: guide.published, dateModified: guide.modified, inLanguage: "en", mainEntityOfPage: url, image: `${siteUrl()}/og-image.png`, author: org, publisher: org },
      { "@type": "BreadcrumbList", itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: `${siteUrl()}/` },
        { "@type": "ListItem", position: 2, name: "Guides", item: `${siteUrl()}/guides` },
        { "@type": "ListItem", position: 3, name: guide.title, item: url },
      ] },
      { "@type": "FAQPage", mainEntity: guide.faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) },
    ],
  }).replace(/</g, "\\u003c");
  const full = CLIENT_GUIDE_SECTION[guide.slug];
  const related = guide.related.map((s) => GUIDES.find((g) => g.slug === s)).filter((g): g is Guide => !!g);

  return (
    <div className="landing">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ld }} />
      <header className="landing-nav">
        <Link href="/" className="row" style={{ gap: 10, fontWeight: 700 }}><Logo size={36} /> {PRODUCT_NAME}</Link>
        <Link className="btn btn-secondary btn-sm" href="/login">Sign in</Link>
      </header>
      <main id="main" className="legal">
        <nav aria-label="Breadcrumb" className="muted" style={{ fontSize: "0.85rem" }}>
          <Link href="/">Home</Link> &rsaquo; <Link href="/guides">Guides</Link> &rsaquo; {guide.title}
        </nav>
        <h1>{guide.h1}</h1>
        <p className="muted">Published {longDate(guide.published)}{guide.modified !== guide.published && <> &middot; Updated {longDate(guide.modified)}</>}</p>
        <p style={{ fontSize: "1.08rem", background: "var(--brand-soft, #e3f4eb)", borderRadius: 10, padding: "14px 16px" }}>{guide.answer}</p>
        {full && (
          <p className="muted" style={{ fontSize: "0.95rem" }}>
            Want every step? The <a href={`/guide#${full.hash}`}>client guide</a> covers {full.label} in full detail.
          </p>
        )}
        {guide.sections.map((s) => (
          <section key={s.h2}>
            <h2>{s.h2}</h2>
            {s.p?.map((t) => <p key={t}>{t}</p>)}
            {s.ul && <ul>{s.ul.map((t) => <li key={t}>{t}</li>)}</ul>}
            {s.ol && <ol style={{ paddingLeft: 20 }}>{s.ol.map((t) => <li key={t}>{t}</li>)}</ol>}
          </section>
        ))}
        <h2>Frequently asked questions</h2>
        {guide.faq.map((f) => (<div key={f.q}><h3 style={{ fontSize: "1rem", margin: "14px 0 4px" }}>{f.q}</h3><p>{f.a}</p></div>))}
        <p style={{ marginTop: 28 }}><strong>Want this on your WhatsApp?</strong> <Link href="/">{PRODUCT_NAME}</Link> is a WhatsApp AI assistant for small businesses. It is in beta and free for now. <Link href="/signup">Get started</Link>.</p>
        <h2>Related guides</h2>
        <ul>{related.map((r) => <li key={r.slug}><Link href={`/guides/${r.slug}`}>{r.h1}</Link></li>)}</ul>
        <p><Link href="/guides">All guides</Link></p>
        <CompanyLine className="muted" />
      </main>
    </div>
  );
}
