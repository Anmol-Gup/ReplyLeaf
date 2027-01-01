// The one place for what the assistant knows about a business. The owner uploads ONE file; its text is saved in
// clients.kb_text, which is sent with every message, so nothing is missed by a search. A new file replaces it.
export const MAX_INFO_CHARS = 20_000;
export const BACKUP_TITLE = "Previous information";
export const EXAMPLE_FILE = "/business-info-example.docx";

export const normaliseInfo = (s: string) => s.replace(/\r\n?/g, "\n").trim();

/** A rough, free check of the things customers ask about most. It only hints; it never blocks saving. */
export function missingDetails(text: string): string[] {
  const checks: [string, RegExp][] = [
    ["prices", /₹|\brs\.?\s*\d|\binr\b|\$\s*\d|\bprices?\b|\bfees?\b|\bcharges?\b/i],
    ["opening hours", /\btimings?\b|\bhours\b|\bopen\b|\b\d{1,2}(:\d{2})?\s*[ap]\.?m\b/i],
    ["address", /\baddress\b|\broad\b|\bstreet\b|\bmarket\b|\bnagar\b|\bonline\b/i],
    ["phone number or email", /(\+?\d[\d\s-]{8,}\d)|\S+@\S+\.\S+/],
  ];
  return checks.filter(([, re]) => !re.test(text)).map(([label]) => label);
}

/** Adds an answered question to the information. */
export const appendAnswer = (info: string | null, question: string, answer: string) =>
  [normaliseInfo(info ?? ""), `Q: ${question.replace(/\s+/g, " ").trim()}\nA: ${normaliseInfo(answer)}`].filter(Boolean).join("\n\n");
