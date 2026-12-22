import { test } from "node:test";
import assert from "node:assert/strict";
import { GUIDES } from "../lib/guides";

const words = (s: string) => s.trim().split(/\s+/).length;

test("every guide has a unique slug, a title that fits with the site name, and a short direct answer of 40-60 words", () => {
  assert.equal(new Set(GUIDES.map((g) => g.slug)).size, GUIDES.length);
  for (const g of GUIDES) {
    assert.ok(`${g.title} | Replyleaf`.length <= 60, `title too long: ${g.slug}`);
    assert.ok(g.description.length <= 155, `description too long: ${g.slug}`);
    const n = words(g.answer);
    assert.ok(n >= 40 && n <= 60, `answer is ${n} words: ${g.slug}`);
    assert.ok(g.faq.length >= 2, `needs a short FAQ: ${g.slug}`);
  }
});

test("related guides exist and no guide states a price or a calendar connection", () => {
  const slugs = new Set(GUIDES.map((g) => g.slug));
  for (const g of GUIDES) {
    for (const r of g.related) assert.ok(slugs.has(r), `unknown related guide ${r} in ${g.slug}`);
    const text = JSON.stringify(g);
    assert.doesNotMatch(text, /[₹$]\s?\d/, `a price appears in ${g.slug}`);
    assert.doesNotMatch(text, /connects to your calendar|syncs with your calendar/i);
  }
});
