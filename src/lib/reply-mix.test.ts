import { strict as assert } from "node:assert";
import test from "node:test";
import { mixKey, monthOf, replyKind } from "./reply-mix";

test("\"ikke nu\" bliver ikke talt som et nej", () => {
  // Det var den største levende bunke, og den lå gemt inde i "nej tak".
  assert.equal(replyKind({ interest: "not_interested", summary: "Klubben er ikke interesseret lige nu, men vil gerne kontaktes next season" }), "not-now");
  assert.equal(replyKind({ interest: "not_interested", summary: "Kassie skriver: not now, but I will keep this for future options" }), "not-now");
  assert.equal(replyKind({ interest: "not_interested", summary: "De er ikke interesserede i at skifte system" }), "not-interested");
});

test("forkert målgruppe tæller for sig, så svarprocenten ikke lyver", () => {
  assert.equal(replyKind({ interest: "not_interested", summary: "We are a parks and rec department" }), "wrong-target");
  assert.equal(replyKind({ summary: "Afsenderen har nothing to do with klubben" }), "wrong-target");
});

test("afmelding og interesse bliver genkendt", () => {
  assert.equal(replyKind({ interest: "unsubscribe", summary: "Take us off your list" }), "unsubscribe");
  assert.equal(replyKind({ interest: "interested", summary: "Send mig et link" }), "interested");
  assert.equal(replyKind({ category: "setup", summary: "Vil gerne sættes op" }), "interested");
  assert.equal(replyKind({ summary: "Autosvar om ferie" }), "other");
});

test("tællerne er adskilt per måned", () => {
  assert.equal(monthOf(new Date("2026-11-23T18:00:00Z")), "2026-11");
  assert.equal(mixKey("2026-11", "not-now"), "sales:reply-mix:2026-11:not-now");
  assert.notEqual(mixKey("2026-12", "not-now"), mixKey("2026-11", "not-now"));
});
