const assert = require("assert");
const E = require("../assets/js/estimator.js");
const P = require("../data/prices.json");
let n = 0;
function t(name, fn) { fn(); n++; console.log("ok   " + name); }
const base = { dest: "wdw", month: "2027-03", nights: 5, adults: 2, kids: 0, infants: 0, parks: ["EPCOT"], days: 4, hopper: false, hotel: "pop", rooms: "auto", ll: "none", food: "none" };
const est = o => E.estimate(P, Object.assign({}, base, o));
const line = (r, id) => r.lines.find(l => l.id === id);

t("prices.json is dated and every source id used exists", () => {
  assert.strictEqual(P.meta.asOf, "2026-12-06");
  const ids = new Set(P.sources.map(s => s.id));
  P.sources.forEach(s => { assert.ok(s.url.startsWith("https://") && /^\d{4}-\d{2}-\d{2}$/.test(s.checked) && s.used); });
  const walk = o => { if (o && typeof o === "object") Object.keys(o).forEach(k => { if (/source/i.test(k) && Array.isArray(o[k]) && typeof o[k][0] === "string") o[k].forEach(i => assert.ok(ids.has(i), "unknown source " + i)); walk(o[k]); }); };
  walk(P);
});
t("every range in the table is low <= high", () => {
  const walk = o => { if (Array.isArray(o) && o.length === 2 && o.every(x => typeof x === "number")) assert.ok(o[0] <= o[1], JSON.stringify(o)); else if (o && typeof o === "object") Object.values(o).forEach(walk); };
  walk(P.wdw); walk(P.dlr);
});
t("season index: December is peak, summer and January are value, March is regular", () => {
  assert.strictEqual(E.seasonName(P, "2026-12"), "peak");
  assert.strictEqual(E.seasonName(P, "2027-08"), "value");
  assert.strictEqual(E.seasonName(P, "2027-01"), "value");
  assert.strictEqual(E.seasonName(P, "2027-03"), "regular");
  for (let m = 1; m <= 12; m++) { const s = E.seasonIndex(P, "2027-" + String(m).padStart(2, "0")); assert.ok(s >= 0 && s <= 1); }
});
t("low <= typical <= high on every line for both destinations, all months, a spread of options", () => {
  ["wdw", "dlr"].forEach(dest => P[dest].months.forEach(month => [1, 3, 5].forEach(days => ["pop", "off", "none"].forEach(hotel => {
    const r = E.estimate(P, Object.assign({}, base, { dest, month, days, hotel, kids: 2, ll: "all", food: "mixed", hopper: true, parks: [P[dest].parks[0]] }));
    r.lines.forEach(l => assert.ok(l.low <= l.typical && l.typical <= l.high, dest + " " + month + " " + l.id));
    assert.ok(r.totals.low <= r.totals.typical && r.totals.typical <= r.totals.high);
  }))));
});
t("WDW 3-day adult ticket sits inside Disney's published range, with tax", () => {
  const r = est({ days: 3, adults: 1, hotel: "none" }), l = line(r, "tickets-adult");
  assert.ok(l.low >= Math.round(381 * 1.065) - 1 && l.high <= Math.round(593 * 1.065) + 1, JSON.stringify(l));
});
t("WDW December 3-day typical is near the real quote Orlando Scout saw ($569 before tax)", () => {
  const r = est({ month: "2026-12", days: 3, adults: 1, hotel: "none" }), pre = line(r, "tickets-adult").typical / 1.065;
  assert.ok(Math.abs(pre - 568.86) < 35, "typical pre-tax " + pre);
});
t("kids pay the child price, under-3s are free", () => {
  const a = est({ adults: 2, kids: 0, infants: 0, hotel: "none" }), b = est({ adults: 2, kids: 3, infants: 2, hotel: "none" });
  assert.strictEqual(line(a, "tickets-adult").typical, line(b, "tickets-adult").typical);
  assert.ok(line(b, "tickets-child").typical > 0 && line(b, "tickets-child").typical < line(b, "tickets-adult").typical * 1.6);
  assert.ok(b.notes.some(x => x.includes("under 3")));
});
t("Park Hopper costs more and is ignored for a 1-day WDW ticket", () => {
  assert.ok(line(est({ hopper: true }), "tickets-adult").typical > line(est({}), "tickets-adult").typical);
  const r = est({ days: 1, hopper: true }); assert.strictEqual(r.input.hopper, false); assert.ok(r.notes.some(x => x.includes("Park Hopper starts at 2 days")));
});
t("1-day WDW ticket is priced by park and uses the most expensive park picked", () => {
  const ak = line(est({ days: 1, parks: ["Animal Kingdom"], hotel: "none" }), "tickets-adult").typical, mk = line(est({ days: 1, parks: ["Animal Kingdom", "Magic Kingdom"], hotel: "none" }), "tickets-adult").typical;
  assert.ok(mk > ak);
});
t("hotel: rooms, nights and tax multiply correctly", () => {
  const one = line(est({ nights: 2, hotel: "pop", adults: 2 }), "hotel").typical, two = line(est({ nights: 2, hotel: "pop", adults: 4, kids: 1 }), "hotel").typical;
  assert.ok(Math.abs(two - one * 2) <= 2, one + " vs " + two);
  const night = line(est({ nights: 1, adults: 1, hotel: "pop" }), "hotel").typical, night4 = line(est({ nights: 4, adults: 1, hotel: "pop" }), "hotel").typical;
  assert.ok(Math.abs(night4 - night * 4) <= 3);
  const off = line(est({ nights: 2, hotel: "off", offNightly: 1, adults: 2 }), "hotel").typical; assert.strictEqual(off, Math.round(130 * 2 * 1.125));
});
t("All-Star resorts use the 13.5% tax", () => {
  const l = line(est({ hotel: "allstar-music", nights: 1, adults: 1 }), "hotel"); assert.ok(l.detail.includes("13.5%"));
});
t("no hotel means no hotel line", () => { assert.strictEqual(line(est({ hotel: "none" }), "hotel"), undefined); });
t("Lightning Lane: half days is about half the full cost", () => {
  const all = line(est({ ll: "all", days: 4 }), "lightning").typical, half = line(est({ ll: "half", days: 4 }), "lightning").typical;
  assert.strictEqual(half * 2, all);
});
t("Disneyland: multi-day prices are fixed, 1-day uses the tier calendar", () => {
  const d = o => E.estimate(P, Object.assign({}, base, { dest: "dlr", month: "2027-03", hotel: "none", parks: ["Disneyland Park"] }, o));
  const r = d({ days: 3, adults: 1 }), l = line(r, "tickets-adult"); assert.deepStrictEqual([l.low, l.typical, l.high], [425, 425, 425]);
  const h = line(d({ days: 3, adults: 1, hopper: true }), "tickets-adult"); assert.strictEqual(h.typical, 550);
  const one = line(d({ days: 1, adults: 1, month: "2026-12" }), "tickets-adult"); assert.deepStrictEqual([one.low, one.typical, one.high], [174, 199, 224]);
  assert.strictEqual(line(d({ days: 2, adults: 1, kids: 1 }), "tickets-child").typical, 315);
});
t("Disneyland has no dining plan and the estimate says so", () => {
  const r = E.estimate(P, Object.assign({}, base, { dest: "dlr", month: "2027-03", hotel: "dlh", parks: ["Disneyland Park"], food: "quick", days: 2 }));
  assert.ok(r.warnings.some(w => w.includes("no dining plan"))); assert.ok(line(r, "food").label.startsWith("Food"));
});
t("WDW dining plans need a Disney resort and use the 2026 plan prices", () => {
  const ok = line(est({ food: "quick", nights: 2, adults: 2, kids: 1 }), "food"); assert.strictEqual(ok.typical, Math.round((2 * 60.47 + 26.16) * 2));
  const full = line(est({ food: "full", nights: 1, adults: 1 }), "food"); assert.strictEqual(full.typical, Math.round(98.59));
  const bad = est({ food: "full", hotel: "off" }); assert.ok(bad.warnings.some(w => w.includes("only sold with a Disney resort")));
});
t("totals are the sum of the (rounded) lines; per-person and per-day use party size and trip days", () => {
  const r = est({ adults: 2, kids: 2, infants: 1, nights: 4, ll: "all", food: "mixed" });
  assert.strictEqual(r.totals.typical, r.lines.reduce((a, l) => a + l.typical, 0));
  assert.strictEqual(r.party, 5); assert.strictEqual(r.tripDays, 5);
  assert.strictEqual(r.perPerson.typical, Math.round(r.totals.typical / 5)); assert.strictEqual(r.perDay.typical, Math.round(r.totals.typical / 5));
});
t("bad input is clamped, never NaN", () => {
  const r = E.estimate(P, { dest: "zzz", month: "nope", nights: -4, adults: 0, kids: 99, days: 40, hotel: "ghost", ll: "x", food: "y", parks: ["Nowhere"] });
  assert.strictEqual(r.input.dest, "wdw"); assert.ok(r.input.adults >= 1 && r.input.kids <= 8 && r.input.days <= 6);
  [r.totals.low, r.totals.typical, r.totals.high, r.perPerson.typical, r.perDay.typical].forEach(v => assert.ok(Number.isFinite(v)));
});
t("warnings: more parks than days without hopper; more ticket days than trip days", () => {
  assert.ok(est({ parks: ["EPCOT", "Magic Kingdom", "Animal Kingdom"], days: 2 }).warnings.some(w => w.includes("3 parks")));
  assert.ok(est({ nights: 1, days: 4 }).warnings.some(w => w.includes("more ticket days")));
});
t("share link round-trips every choice", () => {
  const r = est({ kids: 3, infants: 1, hopper: true, ll: "half", food: "splurge", hotel: "off", offNightly: 2, parks: ["EPCOT", "Hollywood Studios"], rooms: 2 });
  const back = E.estimate(P, E.decodeState("#" + E.encodeState(r.input)));
  assert.deepStrictEqual(back.input, r.input); assert.strictEqual(back.totals.typical, r.totals.typical);
  assert.deepStrictEqual(E.decodeState("#garbage%%%&p=%E0"), { hopper: false }); assert.ok(Number.isFinite(E.estimate(P, E.decodeState("#d=dlr&m=2027-02&p=%E0")).totals.typical));
});
t("summary text carries the estimate disclaimer and totals", () => {
  const r = est({}), s = E.toText(P, r, "https://x.test/#a");
  assert.ok(s.startsWith("TRIP ESTIMATE, not an official Disney quote") && s.includes("Total (low / typical / high)") && s.includes("not affiliated with Disney") && s.includes("2026-12-06"));
});
console.log("\n" + n + " tests passed");
