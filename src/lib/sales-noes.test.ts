import { strict as assert } from "node:assert";
import test from "node:test";
import { checkInDue, checkInMail } from "./sales-noes";

test("en dateret opfølgning slår 90-dagesreglen", () => {
  const nov13 = "2026-11-13T00:00:00.000Z";
  // Uden dato: 90 dage efter svaret, altså midt i februar.
  const standard = checkInDue({ at: nov13 });
  assert.equal(new Date(standard).toISOString().slice(0, 7), "2027-02");
  // Med dato: præcis den dag vi har valgt.
  assert.equal(new Date(checkInDue({ at: nov13, dueAt: "2027-01-12T14:00:00.000Z" })).toISOString(), "2027-01-12T14:00:00.000Z");
  // En ulæselig dato falder tilbage på reglen frem for at sende med det samme.
  assert.equal(checkInDue({ at: nov13, dueAt: "i januar" }), standard);
});

test("opfølgningen siger hvilken måned klubben skrev i", () => {
  assert.match(checkInMail("Bow Brook Tennis Club", null, "2026-11-13T00:00:00.000Z").body, /In November you said/);
  assert.match(checkInMail("X", null).body, /A few months ago/, "uden dato beholder vi den gamle formulering");
});

test("opfølgningen kan stadig afmeldes og har adressen med", () => {
  const mail = checkInMail("Newport Pickleball Club", "https://racketbuddy.app/for/abc", "2026-11-13T00:00:00.000Z");
  assert.match(mail.body, /PTMove LLC/);
  assert.match(mail.body, /no thanks/);
  assert.match(mail.body, /racketbuddy\.app\/for\/abc/);
  assert.match(mail.subject, /Newport Pickleball Club/);
});
