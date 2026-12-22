// Run after a deploy: `npm run indexnow` (every URL in the live sitemap) or
// `npm run indexnow -- https://replyleaf.vercel.app/guides ...` (specific URLs).
// IndexNow tells Bing, Yandex and others about new or changed pages. Google does not use it.
// The key is public by design: it is also served at https://<host>/<key>.txt, so no secret is stored here.
import { readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SITE = (process.env.SITE_URL?.trim() || "https://replyleaf.vercel.app").replace(/\/+$/, "");
const HOST = new URL(SITE).host;
const pub = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "public");
const keyFile = readdirSync(pub).find((f) => /^[0-9a-f]{32}\.txt$/.test(f));
if (!keyFile) throw new Error("IndexNow key file not found in public/");
const key = keyFile.replace(".txt", "");

let urls = process.argv.slice(2);
if (urls.length === 0) {
  const xml = await (await fetch(`${SITE}/sitemap.xml`)).text();
  urls = [...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]);
}
if (urls.length === 0) throw new Error("No URLs to submit");

const res = await fetch("https://api.indexnow.org/indexnow", {
  method: "POST",
  headers: { "Content-Type": "application/json; charset=utf-8" },
  body: JSON.stringify({ host: HOST, key, keyLocation: `${SITE}/${keyFile}`, urlList: urls }),
});
console.log(`IndexNow: ${res.status} ${res.statusText} for ${urls.length} URLs`);
if (!res.ok && res.status !== 202) process.exit(1);
