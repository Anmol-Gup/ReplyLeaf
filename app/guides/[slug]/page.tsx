import type { Metadata } from "next";
import { notFound } from "next/navigation";
import GuidePage from "../../../components/GuidePage";
import { GUIDES, guideBySlug } from "../../../lib/guides";

export const dynamicParams = false;
export function generateStaticParams() { return GUIDES.map((g) => ({ slug: g.slug })); }

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const g = guideBySlug((await params).slug);
  if (!g) return {};
  return {
    title: g.title,
    description: g.description,
    alternates: { canonical: `/guides/${g.slug}` },
    twitter: { card: "summary_large_image", title: `${g.title} | Replyleaf`, description: g.description, images: ["/og-image.png"] },
    openGraph: { type: "article", title: `${g.title} | Replyleaf`, description: g.description, url: `/guides/${g.slug}`, publishedTime: g.published, modifiedTime: g.modified, images: [{ url: "/og-image.png", width: 1200, height: 630 }] },
  };
}

export default async function Guide({ params }: { params: Promise<{ slug: string }> }) {
  const g = guideBySlug((await params).slug);
  if (!g) notFound();
  return <GuidePage guide={g} />;
}
