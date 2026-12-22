import type { MetadataRoute } from "next";
import { GUIDES } from "../lib/guides";
import { PUBLIC_PATHS, siteUrl } from "../lib/site";

// Public pages plus every help article, each with the date it last changed.
export default function sitemap(): MetadataRoute.Sitemap {
  const pages = PUBLIC_PATHS.map((p) => ({ url: `${siteUrl()}${p === "/" ? "" : p}`, changeFrequency: (p === "/" ? "weekly" : "monthly") as "weekly" | "monthly", priority: p === "/" ? 1 : p === "/guide" || p === "/guides" ? 0.7 : 0.3 }));
  const guides = GUIDES.map((g) => ({ url: `${siteUrl()}/guides/${g.slug}`, lastModified: g.modified, changeFrequency: "monthly" as const, priority: 0.6 }));
  return [...pages, ...guides];
}
