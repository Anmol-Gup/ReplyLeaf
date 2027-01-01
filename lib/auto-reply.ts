// "Don't reply to this person" is kept as a tag on the contact, so no database change is needed and the owner can see it.
export const NO_REPLY_TAG = "no auto reply";

export const repliesOff = (tags: unknown): boolean =>
  Array.isArray(tags) && tags.some((t) => typeof t === "string" && t.trim().toLowerCase() === NO_REPLY_TAG);

export function withRepliesOff(tags: string[], off: boolean): string[] {
  const rest = tags.filter((t) => t.trim().toLowerCase() !== NO_REPLY_TAG);
  return off ? [NO_REPLY_TAG, ...rest].slice(0, 20) : rest;
}
