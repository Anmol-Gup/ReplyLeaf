// The public address of the site, for the sitemap, canonical links and share previews (no trailing slash). Set SITE_URL when a custom domain is used.
export const siteUrl = (): string => (process.env.SITE_URL?.trim() || "https://replyleaf.vercel.app").replace(/\/+$/, "");

/** The pages that search engines may list. Everything behind a login is left out. */
export const PUBLIC_PATHS = ["/", "/guide", "/guides", "/privacy", "/terms"] as const;
