// One-off (23 Nov 2026): give the campaign something to say yes to.
//
// 715 clubs written to, 27 replies, and not one of them asked for anything —
// no demo, no call, no link. The clubs without online booking reply at 4.3%
// against 1.8% for the rest, so the targeting is right and the attention is
// real. What is missing is a next step: "would the free club page be useful
// to start with?" asks a club to imagine something and come back with a
// decision, which is work, so nobody does it.
//
// The ask is now a single line they can send back without thinking: two
// courts and the hours. That line is itself the setup, so answering it is
// the close rather than the start of a sales process.
import { db } from "./db";

const FLAG = "oneoff:nosystem-ask:2026-11-23";
const html = (t: string) => t.split("\n").map((l) => `<div>${l ? l.replace(/&/g, "&amp;").replace(/</g, "&lt;") : "<br>"}</div>`).join("");

export async function rewriteNoSystemAskOnce() {
  const key = process.env.INSTANTLY_API_KEY;
  if (!key) return { done: true };
  if (await db.platformSetting.findUnique({ where: { key: FLAG } }).catch(() => null)) return { done: true };
  await db.platformSetting.create({ data: { key: FLAG, value: new Date().toISOString() } });
  const { tellOwner } = await import("./founding-offer");
  try {
    const { noSystemCampaignId, NOSYSTEM_SEQUENCE } = await import("./instantly-nosystem-campaign");
    const id = await noSystemCampaignId();
    if (!id) throw Error("Kampagnen findes ikke.");
    // Keep the old wording, so the before/after can be compared later.
    const backup = await fetch(`https://api.instantly.ai/api/v2/campaigns/${id}`, { headers: { authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(15_000) });
    if (backup.ok) {
      const value = JSON.stringify((await backup.json() as { sequences?: unknown }).sequences ?? null).slice(0, 100_000);
      await db.platformSetting.upsert({ where: { key: "sales:nosystem-copy-backup:2026-11-23" }, create: { key: "sales:nosystem-copy-backup:2026-11-23", value }, update: { value } }).catch(() => {});
    }
    const sequences = [{ steps: NOSYSTEM_SEQUENCE.map((s) => ({ type: "email", delay: s.delay, variants: [{ subject: s.subject, body: html(s.body) }] })) }];
    const res = await fetch(`https://api.instantly.ai/api/v2/campaigns/${id}`, {
      method: "PATCH",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({ sequences }),
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) throw Error(`Instantly ${res.status}: ${(await res.text()).slice(0, 300)}`);
    await tellOwner(
      "RacketBuddy: kampagnen beder nu om noget konkret",
      [
        "27 svar, og ingen af dem bad om noget. Det var ikke målgruppen — klubber uden online booking svarer 4,3 % mod 1,8 % for resten — det var spørgsmålet til sidst.",
        "",
        "Før: \"Would the free club page be useful to start with?\"",
        "Nu: \"reply with two courts and the hours you'd open — and I'll switch it on this week.\"",
        "",
        "Forskellen er, at svaret i sig selv er opsætningen. De skal ikke beslutte sig for noget, de skal skrive én linje.",
        "Den gamle tekst er gemt, så vi kan sammenligne før og efter.",
      ].join("\n"),
    ).catch(() => null);
    return { rewritten: true, id };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    await tellOwner("RacketBuddy: kunne ikke opdatere kampagnens spørgsmål", msg).catch(() => null);
    return { error: msg };
  }
}
