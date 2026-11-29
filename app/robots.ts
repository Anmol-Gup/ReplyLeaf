import type { MetadataRoute } from "next";
import { siteUrl } from "../lib/site";

// Public pages may be listed; the dashboard, admin console, API and sign-in flows are not for search engines.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/dashboard", "/admin", "/api", "/onboarding", "/auth", "/pending", "/verified", "/reset-password", "/forgot-password"] }],
    sitemap: `${siteUrl()}/sitemap.xml`,
  };
}
