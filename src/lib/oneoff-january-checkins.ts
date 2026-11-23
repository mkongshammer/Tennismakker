// One-off (23 Nov 2026): the four clubs that answered "not now" get their
// check-in in January, not in February.
//
// Read in their own words, none of these is a no. They are a season and a
// budget away from a yes, and the 90-day rule would land them in the middle
// of February — after the point where a club has already decided how next
// season runs. January is the moment.
//
// A club that is on the permanent opt-out list is left exactly where it is.
// Being wrong about that costs far more than a late follow-up, so this
// reports such a case for a person to judge rather than undoing it.
import { db } from "./db";

const FLAG = "oneoff:january-checkins:2026-11-23";
const DUE = "2027-01-12T14:00:00.000Z"; // a Tuesday, mid-morning US east coast

const CLUBS = [
  { email: "mwelcom@netenniscenter.com", club: "New England Tennis Center", at: "2026-11-21T00:00:00.000Z", said: "Thanks Not now" },
  { email: "info@newportpickleball.com", club: "Newport Pickleball Club", at: "2026-11-13T00:00:00.000Z", said: "Not now, but I will keep this for future options" },
  { email: "bowbrookclub@gmail.com", club: "Bow Brook Tennis Club", at: "2026-11-13T00:00:00.000Z", said: `"not now" would be the correct sentiment` },
  { email: "nytc@advantagetennisclubs.com", club: "New York Tennis Club", at: "2026-11-13T00:00:00.000Z", said: "not now thanks!" },
];

export async function scheduleJanuaryCheckInsOnce() {
  if (await db.platformSetting.findUnique({ where: { key: FLAG } }).catch(() => null)) return { done: true };
  await db.platformSetting.create({ data: { key: FLAG, value: new Date().toISOString() } });
  const { tellOwner } = await import("./founding-offer");
  const { hash } = await import("./sales-autopilot");
  const lines: string[] = [];
  let set = 0;
  try {
    for (const c of CLUBS) {
      const suppressed = await db.platformSetting.findUnique({ where: { key: `sales:suppressed:${hash(c.email)}` } }).catch(() => null);
      if (suppressed) {
        lines.push(`${c.club}: står på afmeldingslisten og er IKKE rørt. De skrev "${c.said}", så det ser ud til at være filet forkert — sig til, hvis den skal rettes.`);
        continue;
      }
      const key = `sales:no:${hash(c.email)}`;
      const row = await db.platformSetting.findUnique({ where: { key } }).catch(() => null);
      const existing = row ? (JSON.parse(row.value) as { at?: string; checkedInAt?: string }) : null;
      if (existing?.checkedInAt) { lines.push(`${c.club}: har allerede fået sin opfølgning, rørt ikke.`); continue; }
      const value = JSON.stringify({ email: c.email.toLowerCase(), club: c.club, at: existing?.at ?? c.at, dueAt: DUE });
      await db.platformSetting.upsert({ where: { key }, create: { key, value }, update: { value } });
      lines.push(`${c.club}: opfølgning sat til 12. januar.`);
      set++;
    }
    await tellOwner(
      `RacketBuddy: ${set} "ikke nu"-klubber får opfølgning i januar`,
      [
        "De her fire sagde ikke nej — de sagde ikke nu. 90-dagesreglen ville ramme dem midt i februar, hvor en klub for længst har besluttet, hvordan næste sæson kører. Derfor 12. januar i stedet.",
        "",
        ...lines.map((l) => `- ${l}`),
        "",
        "De får én kort opfølgning hver, og ikke flere medmindre de svarer. Mailen siger nu hvilken måned de skrev i, i stedet for \"for et par måneder siden\".",
      ].join("\n"),
    ).catch(() => null);
    return { set, lines };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    await tellOwner("RacketBuddy: kunne ikke sætte januar-opfølgningerne", msg).catch(() => null);
    return { error: msg };
  }
}
