import type { MetadataRoute } from "next";
import { PUBLIC_PATHS, siteUrl } from "../lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  return PUBLIC_PATHS.map((p) => ({ url: `${siteUrl()}${p === "/" ? "" : p}`, changeFrequency: p === "/" ? "weekly" : "monthly", priority: p === "/" ? 1 : p === "/guide" ? 0.7 : 0.3 }));
}
