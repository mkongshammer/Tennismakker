// One-off (27 Nov 2026): deal with the week the assistant was blind.
//
// From 21 to 27 November the OpenAI account had no credits, so every club
// reply was logged as "AI'en fejlede" and nothing followed from any of them.
// The sequences kept running regardless. One club wrote "Stop" on 25 November
// and was still in a campaign two days later; others said "not now" and were
// never booked for a follow-up.
//
// This reads those logged replies with the plain rules instead and does what
// should have been done at the time. It only acts where the reply is
// unmistakable; anything else is listed for a person to read.
import { db } from "./db";

const FLAG = "oneoff:catchup-replies:2026-11-27";
const SINCE = "2026-11-19T00:00:00.000Z";

export async function catchUpOnMissedRepliesOnce() {
  if (await db.platformSetting.findUnique({ where: { key: FLAG } }).catch(() => null)) return { done: true };
  await db.platformSetting.create({ data: { key: FLAG, value: new Date().toISOString() } });
  const { tellOwner } = await import("./founding-offer");
  try {
    const { plainReading } = await import("./reply-fallback");
    const { addressOf } = await import("./email-assistant");
    const { hash } = await import("./sales-autopilot");
    const rows = await db.platformSetting.findMany({ where: { key: { startsWith: "mail:log:" } }, take: 2000, orderBy: { key: "desc" } });

    const stopped: string[] = [], softNo: string[] = [], unreadable: string[] = [];
    for (const row of rows) {
      let log: { at?: string; channel?: string; from?: string; text?: string; category?: string; subject?: string };
      try { log = JSON.parse(row.value); } catch { continue; }
      if (log.channel !== "sales" || !log.text || !log.from) continue;
      if (!log.at || log.at < SINCE) continue;
      // Only the ones the assistant never managed to read.
      if (log.category !== "ai-error" && log.category !== "daily-cap") continue;
      const addr = addressOf(log.from);
      const plain = plainReading(log.text);
      if (plain.interest === "unsubscribe") {
        const h = hash(addr);
        await db.platformSetting.upsert({ where: { key: `sales:suppressed:${h}` }, create: { key: `sales:suppressed:${h}`, value: new Date().toISOString() }, update: {} }).catch(() => {});
        if (process.env.INSTANTLY_API_KEY) {
          await fetch("https://api.instantly.ai/api/v2/block-lists-entries", {
            method: "POST",
            headers: { authorization: `Bearer ${process.env.INSTANTLY_API_KEY}`, "content-type": "application/json" },
            body: JSON.stringify({ bl_value: addr }),
            signal: AbortSignal.timeout(15_000),
          }).catch(() => null);
        }
        stopped.push(`${addr} (${log.subject ?? ""})`);
      } else if (plain.interest === "not_interested") {
        await (await import("./sales-noes")).recordSoftNo(addr, "", log.at).catch(() => null);
        softNo.push(`${addr}${plain.notNow ? " — ikke nu" : ""}`);
      } else {
        unreadable.push(`${addr}: ${(log.subject ?? "").slice(0, 70)}`);
      }
    }

    await tellOwner(
      "RacketBuddy: ugen hvor AI'en var blind er ryddet op",
      [
        "OpenAI-kontoen havde ingen credits fra 21. til 27. november, så ingen klubsvar blev læst eller besvaret. Kampagnerne kørte videre imens.",
        "",
        stopped.length ? `FRAMELDT NU (de bad om at stoppe og fik det ikke): ${stopped.length}` : "Ingen bad om at stoppe.",
        ...stopped.map((s) => `  - ${s}`),
        "",
        softNo.length ? `Registreret som nej / ikke nu, så de kommer i opfølgningskøen: ${softNo.length}` : "",
        ...softNo.map((s) => `  - ${s}`),
        "",
        unreadable.length ? `Kunne ikke læses uden AI — dem skal du selv kigge på: ${unreadable.length}` : "",
        ...unreadable.slice(0, 25).map((s) => `  - ${s}`),
        "",
        "Fremover: når AI'en ikke kan svare, bliver svaret læst efter faste regler i stedet, så en framelding aldrig afhænger af, om der er penge på API-kontoen.",
      ].filter((l) => l !== "").join("\n"),
    ).catch(() => null);
    return { stopped: stopped.length, softNo: softNo.length, unreadable: unreadable.length };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    await tellOwner("RacketBuddy: kunne ikke rydde op i ugens svar", msg).catch(() => null);
    return { error: msg };
  }
}
