import { strict as assert } from "node:assert";
import test from "node:test";
import { scanOrder, type ScannedLead } from "./club-system-scan";
import { NOSYSTEM_SEQUENCE, INCLUDED } from "./instantly-nosystem-campaign";

const lead = (over: Partial<ScannedLead>): { key: string; lead: ScannedLead } => ({
  key: `sales:lead:${over.email ?? "x"}`,
  lead: { clubName: "C", sport: "tennis", city: "Austin", state: "TX", website: "https://c.example", email: "a@c.example", firstName: "", sourceUrl: "", createdAt: new Date().toISOString(), ...over },
});

test("klubber der ikke er skrevet til endnu bliver tjekket først", () => {
  const rows = [
    lead({ email: "contacted@x", pushedAt: new Date().toISOString() }),
    lead({ email: "waiting@x" }),
  ];
  assert.deepEqual(scanOrder(rows).map((r) => r.lead.email), ["waiting@x", "contacted@x"]);
});

test("en klub bliver kun tjekket én gang, og et dødt site højst tre gange", () => {
  const rows = [
    lead({ email: "done@x", system: "courtreserve" }),
    lead({ email: "none@x", system: "none" }),
    lead({ email: "retry@x", system: "unknown", systemTries: 2 }),
    lead({ email: "giveup@x", system: "unknown", systemTries: 3 }),
    lead({ email: "nosite@x", website: "" }),
    lead({ email: "fresh@x" }),
  ];
  assert.deepEqual(scanOrder(rows).map((r) => r.lead.email), ["retry@x", "fresh@x"]);
});

test("batchen er ikke større end grænsen", () => {
  const rows = Array.from({ length: 50 }, (_, i) => lead({ email: `c${i}@x` }));
  assert.equal(scanOrder(rows, 24).length, 24);
});

test("mail 1 har hele listen over hvad klubben får, prisen og en lille afslutning", () => {
  const first = NOSYSTEM_SEQUENCE[0].body;
  for (const line of INCLUDED) assert.ok(first.includes(line), `mangler: ${line.slice(0, 40)}`);
  assert.ok(first.includes("$50 a month"), "prisen mangler");
  assert.ok(first.includes("first 25 clubs"), "founding-tilbuddet mangler");
  assert.ok(first.includes("10% of lessons"), "trænerkommissionen skal stå der, så den ikke kommer som en overraskelse");
  // Afslutningen skal være noget klubben kan svare på i én linje — 27 svar
  // uden en eneste anmodning viste, at "ville det være nyttigt?" ikke er det.
  assert.ok(/reply with two courts and the hours/.test(first), "afslutningen skal bede om noget konkret");
  assert.ok(/switch it on this week/.test(first), "og den skal sige hvornår det sker");
  assert.ok(!/Would the free club page be useful/.test(first), "det gamle, vage spørgsmål må ikke være tilbage");
  // No commission on the club's own money, said plainly.
  assert.ok(first.includes("no commission on court bookings"));
});

test("alle tre mails har afmelding, adresse og kun variabler vi faktisk sender", () => {
  const allowed = new Set(["firstName", "city", "state", "sport", "clubPage", "companyName"]);
  for (const step of NOSYSTEM_SEQUENCE) {
    assert.ok(step.body.includes("PTMove LLC"), "adressen mangler");
    assert.ok(step.body.includes('reply "no thanks"'), "afmeldingen mangler");
    for (const m of step.body.matchAll(/\{\{(\w+)\}\}/g)) assert.ok(allowed.has(m[1]), `ukendt variabel: ${m[1]}`);
    for (const m of (step.subject ?? "").matchAll(/\{\{(\w+)\}\}/g)) assert.ok(allowed.has(m[1]), `ukendt variabel i emnefeltet: ${m[1]}`);
  }
});

test("ventetiden står på det trin der skal vente bagefter, ikke før", () => {
  // Instantly's `delay` is the wait AFTER a step. Writing the wait on the step
  // it precedes sent mail 1 and mail 2 the same day.
  assert.equal(NOSYSTEM_SEQUENCE[0].delay, 3, "mail 2 kommer 3 dage efter mail 1");
  assert.equal(NOSYSTEM_SEQUENCE[1].delay, 4, "mail 3 kommer 4 dage efter mail 2");
  assert.ok(NOSYSTEM_SEQUENCE.slice(0, -1).every((s) => s.delay > 0), "ingen mail må følge umiddelbart efter den forrige");
});
