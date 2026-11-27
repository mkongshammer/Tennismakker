import { strict as assert } from "node:assert";
import test from "node:test";
import { newTextOnly, plainReading } from "./reply-fallback";

// Every case below is a real reply from the week the assistant was down.

test("vores egen fodtekst må aldrig framelde nogen", () => {
  // Mail 1 slutter med: Just reply "no thanks" and you won't hear from me again.
  // Læste vi hele brødteksten, ville ethvert citeret svar framelde klubben.
  const quotedOnly = `Sounds good, tell me more.

On Tue, Nov 24, 2026 at 5:12 AM Magnus Kongshammer <mk@getracketbuddy.com> wrote:
> PTMove LLC (RacketBuddy), 8 The Green, Ste D, Dover, DE 19901
> Don't want more emails from me? Just reply "no thanks" and you won't hear from me again.`;
  assert.equal(newTextOnly(quotedOnly), "Sounds good, tell me more.");
  assert.equal(plainReading(quotedOnly).interest, "other", "en interesseret klub må ikke blive frameldt af vores egen tekst");
});

test('"Stop" bliver til en framelding', () => {
  const sharon = `Stop\n\nSharon\n281.380.7013\n\nOn Wed, Nov 25, 2026, 10:21 AM Magnus Kongshammer <mk@racketbuddyhq.com> wrote:`;
  assert.equal(plainReading(sharon).interest, "unsubscribe");
});

test("de almindelige nej'er bliver genkendt", () => {
  assert.equal(plainReading(`No, thanks\nSofi\n\nThe Bay Padel Team`).interest, "not_interested");
  assert.equal(plainReading(`Not interested thank you\n\nOn Fri, Nov 27, 2026 at 7:21 AM Magnus wrote:`).interest, "not_interested");
  assert.equal(plainReading(`no thanks\n\nOn Wed, Nov 25, 2026 at 10:06 AM Magnus wrote:`).interest, "not_interested");
  assert.equal(plainReading(`"No Thanks"\n\n*Cheryell Woodworth*\n*SDTC Club Manager*`).interest, "not_interested");
});

test('"not now" bliver markeret, så klubben kommer igen i stedet for at blive lukket', () => {
  const mainland = `not now\n\nOn Mon, 23 Nov 2026 at 07:43, Magnus Kongshammer <mk@racketbuddyhq.com> wrote:`;
  const r = plainReading(mainland);
  assert.equal(r.interest, "not_interested");
  assert.equal(r.notNow, true, "forskellen på et nej og et ikke endnu skal overleve, også uden AI");
});

test("alt andet bliver ikke gættet på", () => {
  // En klub der ikke har baner, en restaurant, en autosvar: ingen handling.
  assert.equal(plainReading(`We don't have courts. We are an eco-tour, eco-vacay boat biz.`).interest, "other");
  assert.equal(plainReading(`Thank you for your message. If this is in regard to making a reservation, please call the restaurant at 1-760-777-7424 and one of our host team members will be more than happy to assist you in booking your reservation. We look forward to seeing you soon!`).interest, "other");
  assert.equal(plainReading(``).interest, "other");
});

test("en lang besked bliver overladt til et menneske", () => {
  const long = `Hi Magnus, no thanks for now but ${"we have a lot going on this season and ".repeat(20)}`;
  assert.equal(plainReading(long).interest, "other", "et langt svar er en samtale, ikke et et-ords-svar");
});
