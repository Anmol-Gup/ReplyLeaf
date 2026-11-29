import { Analytics } from "@vercel/analytics/next";
import "./globals.css";
import { AUTH_HASH_SCRIPT } from "../lib/auth-links";
import type { Metadata } from "next";
import { PRODUCT_NAME } from "../lib/brand";
import { siteUrl } from "../lib/site";

const TITLE = "WhatsApp AI Assistant for Small Businesses";
const DESCRIPTION = "Replyleaf is a WhatsApp AI assistant for small businesses. It answers customer questions from your knowledge, captures leads, collects appointment requests and hands chats to your team.";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: { default: `${TITLE} | ${PRODUCT_NAME}`, template: `%s | ${PRODUCT_NAME}` },
  description: DESCRIPTION,
  keywords: ["WhatsApp AI assistant", "WhatsApp automation", "WhatsApp chatbot for business", "WhatsApp customer support", "WhatsApp Business API", "AI customer replies", "appointment requests on WhatsApp"],
  applicationName: PRODUCT_NAME,
  openGraph: { type: "website", siteName: PRODUCT_NAME, title: `${TITLE} | ${PRODUCT_NAME}`, description: DESCRIPTION, url: "/", images: [{ url: "/og-image.png", width: 1200, height: 630, alt: `${PRODUCT_NAME}: ${TITLE}` }] },
  twitter: { card: "summary_large_image", title: `${TITLE} | ${PRODUCT_NAME}`, description: DESCRIPTION, images: ["/og-image.png"] },
};

// Light theme only: tells the browser never to draw form controls, scrollbars or the page dark.
export const viewport = { colorScheme: "light" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        {/* Redirects old-style email-confirmation links before the page is drawn (see lib/auth-links.ts). */}
        <script dangerouslySetInnerHTML={{ __html: AUTH_HASH_SCRIPT }} />
      </head>
      <body>
        {children}
        <Analytics />
      </body>
    </html>
  );
}
