// Reading a club's reply without an AI.
//
// From 21 to 27 November the OpenAI account was out of credits, so every club
// reply came back as "AI'en fejlede" and nothing was done with any of them.
// Twenty-one replies went unread. One of them said "Stop", and that request
// sat unprocessed for two days while the sequence kept running.
//
// An opt-out must never depend on whether an API account has money on it. So
// when the assistant cannot answer, these plain rules read the reply instead.
// They are deliberately narrow: they recognise the few things a club says
// that we must act on, and say "other" about everything else rather than
// guess.

/**
 * Pure: just what this person wrote, with the mail they were replying to cut
 * away. This matters more than it looks — our own footer contains the words
 * `reply "no thanks"`, so reading the whole body would unsubscribe clubs that
 * said nothing of the sort.
 */
export function newTextOnly(body: string) {
  const text = String(body ?? "").replace(/\r\n/g, "\n");
  const cuts = [
    /^>/m,                                   // quoted lines
    /^On .{0,120}\bwrote:/m,                 // Gmail and most clients
    /^-+\s*Original Message\s*-+/im,
    /^From:\s/m,
    /^Sent from my /im,
    /^_{5,}/m,
  ];
  let end = text.length;
  for (const re of cuts) {
    const m = re.exec(text);
    if (m && m.index < end) end = m.index;
  }
  return text.slice(0, end).trim();
}

const OPT_OUT = /(^|\W)(stop|unsubscribe|remove me|remove us|take me off|take us off|opt[\s-]?out|do not (contact|email)|don'?t (contact|email))(\W|$)/i;
const NO = /(^|\W)(no,?\s*thank\s?you|no,?\s*thanks?|not interested|no interest)(\W|$)/i;
const NOT_NOW = /(^|\W)(not now|not at this time|not right now|maybe later|next (season|year))(\W|$)/i;

export type PlainReading = { interest: "unsubscribe" | "not_interested" | "other"; notNow: boolean; why: string };

/** Pure: what the reply plainly says. Anything unclear stays "other". */
export function plainReading(body: string): PlainReading {
  const said = newTextOnly(body);
  // A long message is a conversation, not a one-word answer, and guessing at
  // one without an AI is how a real lead gets filed as a no.
  if (!said || said.length > 600) return { interest: "other", notNow: false, why: said ? "for langt til at læse uden AI" : "intet nyt indhold" };
  const notNow = NOT_NOW.test(said);
  if (OPT_OUT.test(said)) return { interest: "unsubscribe", notNow, why: "beder os udtrykkeligt om at stoppe" };
  if (notNow) return { interest: "not_interested", notNow, why: "siger ikke nu" };
  if (NO.test(said)) return { interest: "not_interested", notNow, why: "siger nej tak" };
  return { interest: "other", notNow: false, why: "ingen tydelig besked" };
}
