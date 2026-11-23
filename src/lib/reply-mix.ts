// What the replies actually are, month by month.
//
// Until now we counted replies. 27 of them, and the count said the campaign
// was working — while every single one was a no. A number that cannot tell
// "we are all set" from "send me the link" is not a measurement, it is a
// comfort. So each club reply is filed under what it was, and the morning
// mail shows the mix. If a change to the wording works, this is where it
// shows first — long before a sale does.
const database = async () => (await import("./db")).db;

export type ReplyKind = "interested" | "not-now" | "not-interested" | "unsubscribe" | "wrong-target" | "other";

/** Pure: which pile a reply belongs in, from what the assistant decided about it. */
export function replyKind(d: { interest?: string; category?: string; summary?: string }): ReplyKind {
  const said = `${d.summary ?? ""}`.toLowerCase();
  if (d.interest === "unsubscribe") return "unsubscribe";
  // "Not now" is not a no: it is the same club in January. It has been the
  // largest live pile so far, and it was invisible inside "not interested".
  if (/\bnot now\b|not at this time|not right now|maybe later|next (season|year)|future option/.test(said)) return "not-now";
  if (/no facility|nothing to do with|wrong person|parks and rec|we don'?t have (a )?court/.test(said)) return "wrong-target";
  if (d.interest === "interested" || d.category === "setup") return "interested";
  if (d.interest === "not_interested") return "not-interested";
  return "other";
}

export const mixKey = (month: string, kind: ReplyKind) => `sales:reply-mix:${month}:${kind}`;
export const monthOf = (at: Date) => at.toISOString().slice(0, 7);

export async function recordReply(d: { interest?: string; category?: string; summary?: string }, at = new Date()) {
  const kind = replyKind(d);
  const key = mixKey(monthOf(at), kind);
  const db = await database();
  const row = await db.platformSetting.findUnique({ where: { key } }).catch(() => null);
  const next = String((Number(row?.value ?? 0) || 0) + 1);
  await db.platformSetting.upsert({ where: { key }, create: { key, value: next }, update: { value: next } }).catch(() => {});
  return kind;
}

/** This month's mix, biggest pile first. */
export async function replyMix(at = new Date()) {
  const prefix = `sales:reply-mix:${monthOf(at)}:`;
  const rows = await (await database()).platformSetting.findMany({ where: { key: { startsWith: prefix } } }).catch(() => []);
  const mix = rows
    .map((r) => [r.key.slice(prefix.length) as ReplyKind, Number(r.value) || 0] as const)
    .filter(([, n]) => n > 0)
    .sort((a, b) => b[1] - a[1]);
  return { mix, total: mix.reduce((n, [, c]) => n + c, 0) };
}
