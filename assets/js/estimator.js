/* Disney Trip Estimator: core math. No DOM, so it also runs in Node for tests.
   Everything here produces ESTIMATES from the dated table in data/prices.json. It is not Disney pricing. */
(function (root) {
  "use strict";

  var MAX_PARTY = 20;

  function clamp(n, lo, hi) { return Math.min(hi, Math.max(lo, n)); }
  function int(v, lo, hi, dflt) { var n = parseInt(v, 10); return isNaN(n) ? dflt : clamp(n, lo, hi); }
  function lerp(range, pos) { return range[0] + (range[1] - range[0]) * pos; }
  function r0(n) { return Math.round(n); }
  function money(n) { return "$" + Math.round(n).toLocaleString("en-US"); }

  /* Season index 0..1 for a month ("YYYY-MM"), from the averaged, normalised monthly rates of two benchmark resorts. */
  function seasonIndex(prices, month) {
    var mr = prices.wdw.monthRates, i = clamp(parseInt(String(month).slice(5, 7), 10) - 1, 0, 11);
    function norm(a) { var lo = Math.min.apply(null, a), hi = Math.max.apply(null, a); return (a[i] - lo) / (hi - lo); }
    return (norm(mr.popCentury) + norm(mr.caribbeanBeach)) / 2;
  }
  function seasonName(prices, month) {
    var s = seasonIndex(prices, month), t = prices.wdw.seasonThresholds;
    return s >= t.peak ? "peak" : s < t.value ? "value" : "regular";
  }
  /* Low / typical / high positions inside a published low-high range. */
  function hotelPositions(prices, month) {
    var r = prices.wdw.hotelPosRange, p = r[0] + (r[1] - r[0]) * seasonIndex(prices, month), b = prices.wdw.hotelBand;
    return [clamp(p - b, 0, 1), p, clamp(p + b, 0, 1)];
  }

  function normalise(prices, raw) {
    var dest = raw.dest === "dlr" ? "dlr" : "wdw", d = prices[dest];
    var maxDays = dest === "wdw" ? 6 : 5;
    var parks = (raw.parks || []).filter(function (p) { return d.parks.indexOf(p) > -1; });
    if (!parks.length) parks = [d.parks[0]];
    var hotel = raw.hotel === "none" || raw.hotel === "off" || d.resorts.some(function (r) { return r.id === raw.hotel; }) ? raw.hotel : d.resorts[0].id;
    return {
      dest: dest,
      month: d.months.indexOf(raw.month) > -1 ? raw.month : d.months[0],
      nights: int(raw.nights, 1, 21, 5),
      adults: int(raw.adults, 1, 10, 2), kids: int(raw.kids, 0, 8, 0), infants: int(raw.infants, 0, 4, 0),
      parks: parks, days: int(raw.days, 1, maxDays, 4), hopper: !!raw.hopper,
      hotel: hotel, offNightly: int(raw.offNightly, 0, d.offProperty.nightly.length - 1, 1),
      rooms: raw.rooms === "auto" || raw.rooms == null ? "auto" : int(raw.rooms, 1, 6, 1),
      ll: ["none", "half", "all"].indexOf(raw.ll) > -1 ? raw.ll : "none",
      food: ["none", "quick", "full", "budget", "mixed", "splurge"].indexOf(raw.food) > -1 ? raw.food : "mixed"
    };
  }

  function ticketRanges(prices, inp, notes) {
    var d = prices[inp.dest], days = inp.days, hopper = inp.hopper, out;
    if (inp.dest === "wdw") {
      var season = seasonName(prices, inp.month), pos = d.ticketBands[season];
      var adult, child;
      if (days === 1) {
        if (hopper) { notes.push("Park Hopper starts at 2 days at Walt Disney World, so it was left out."); hopper = false; }
        var best = inp.parks.reduce(function (a, p) { var r = d.oneDay[p]; return !a || r[1] > a[1] ? r : a; }, null);
        if (inp.parks.length > 1) notes.push("A 1-day ticket covers one park. We priced the most expensive park you picked.");
        adult = best; child = [best[0] - d.childOneDayDiscount, best[1] - d.childOneDayDiscount];
      } else {
        var m = d.multi[String(days)];
        adult = hopper ? m.hopperAdult : m.adult;
        child = hopper ? [m.child[0] + (m.hopperAdult[0] - m.adult[0]), m.child[1] + (m.hopperAdult[1] - m.adult[1])] : m.child;
      }
      out = { hopper: hopper, tax: d.ticketTax, source: d.ticketSource, season: season,
        adult: pos.map(function (p) { return lerp(adult, p); }), child: pos.map(function (p) { return lerp(child, p); }) };
    } else {
      var t, key;
      if (days === 1) {
        var tiers = d.monthTiers[inp.month].slice().sort(function (a, b) { return a - b; });
        var f = hopper ? ["hopperAdult", "hopperChild"] : ["adult", "child"];
        out = { hopper: hopper, tax: d.ticketTax, source: d.ticketSource, season: "tier " + tiers[0] + " to " + tiers[2],
          adult: tiers.map(function (x) { return d.tiers[x][f[0]]; }), child: tiers.map(function (x) { return d.tiers[x][f[1]]; }) };
      } else {
        t = d.multi[String(days)];
        out = { hopper: hopper, tax: d.ticketTax, source: d.ticketSource, season: "fixed price",
          adult: [0, 1, 2].map(function () { return hopper ? t.hopperAdult : t.adult; }), child: [0, 1, 2].map(function () { return hopper ? t.hopperChild : t.child; }) };
      }
    }
    return out;
  }

  function estimate(prices, raw) {
    var inp = normalise(prices, raw), d = prices[inp.dest], lines = [], notes = [], warnings = [];
    var party = inp.adults + inp.kids + inp.infants, paying = inp.adults + inp.kids, tripDays = inp.nights + 1;
    function add(id, label, detail, tri, src) {
      var v = tri.map(r0); lines.push({ id: id, label: label, detail: detail, low: v[0], typical: v[1], high: v[2], sources: src || [] });
    }

    /* tickets */
    var tk = ticketRanges(prices, inp, notes); inp.hopper = tk.hopper;
    var kind = (inp.days + "-day " + (tk.hopper ? "Park Hopper" : "1-park-per-day")) + " ticket";
    var tkTax = 1 + tk.tax;
    add("tickets-adult", "Adult tickets (ages 10+)", inp.adults + " × " + kind + (tk.tax ? ", incl. " + (tk.tax * 100) + "% tax" : ""), tk.adult.map(function (x) { return x * inp.adults * tkTax; }), tk.source);
    if (inp.kids) add("tickets-child", "Child tickets (ages 3 to 9)", inp.kids + " × " + kind + (tk.tax ? ", incl. " + (tk.tax * 100) + "% tax" : ""), tk.child.map(function (x) { return x * inp.kids * tkTax; }), tk.source);
    if (inp.infants) notes.push(inp.infants + " child" + (inp.infants > 1 ? "ren" : "") + " under 3: free, no ticket needed.");

    /* hotel */
    if (inp.hotel !== "none") {
      var rooms = inp.rooms === "auto" ? Math.ceil(party / 4) : inp.rooms;
      if (party > rooms * 5) warnings.push("That many guests will not fit in " + rooms + " standard room" + (rooms > 1 ? "s" : "") + ". Add rooms.");
      var tri, tax, label, src;
      if (inp.hotel === "off") {
        var nightly = d.offProperty.nightly[inp.offNightly]; tri = [nightly, nightly, nightly]; tax = d.offProperty.tax; label = "Hotel outside Disney (your budget)"; src = [];
      } else {
        var res = d.resorts.filter(function (r) { return r.id === inp.hotel; })[0];
        var pos = inp.dest === "wdw" ? hotelPositions(prices, inp.month) : d.resortPos;
        tri = pos.map(function (p) { return lerp(res.range, p); }); tax = res.tax || d.hotelTax; label = res.name; src = d.resortSource;
      }
      add("hotel", "Hotel: " + label, rooms + " room" + (rooms > 1 ? "s" : "") + " × " + inp.nights + " night" + (inp.nights > 1 ? "s" : "") + ", incl. " + (Math.round(tax * 1000) / 10) + "% tax", tri.map(function (x) { return x * rooms * inp.nights * (1 + tax); }), src);
    }

    /* Lightning Lane */
    if (inp.ll !== "none") {
      var passDays = inp.ll === "all" ? inp.days : Math.ceil(inp.days / 2), ltri;
      if (inp.dest === "wdw") { var bands = d.ticketBands[seasonName(prices, inp.month)]; ltri = bands.map(function (p) { return lerp(d.lightning.range, p); }); }
      else ltri = [d.lightning.low, d.lightning.typical, d.lightning.high];
      add("lightning", "Lightning Lane Multi Pass", paying + " guests × " + passDays + " day" + (passDays > 1 ? "s" : "") + " (ages 3+)", ltri.map(function (x) { return x * paying * passDays; }), d.lightning.source);
    }

    /* food */
    var food = inp.food;
    if ((food === "quick" || food === "full")) {
      if (inp.dest !== "wdw") { warnings.push("Disneyland has no dining plan. A food budget was used instead."); food = "mixed"; }
      else if (inp.hotel === "none" || inp.hotel === "off") { warnings.push("The dining plans are only sold with a Disney resort stay. A mixed food budget was used instead."); food = "mixed"; }
    }
    if (food === "quick" || food === "full") {
      var plan = d.dining[food], c = (inp.adults * plan.adult + inp.kids * plan.child) * inp.nights;
      add("food", plan.label, inp.adults + " adult" + (inp.adults > 1 ? "s" : "") + (inp.kids ? " + " + inp.kids + " child" + (inp.kids > 1 ? "ren" : "") : "") + " × " + inp.nights + " nights at the 2026 plan price", [c, c, c], d.dining.source);
      notes.push(d.dining.note);
    } else if (food !== "none") {
      var f = d.food, base = f[food], eq = inp.adults + inp.kids * f.kidShare;
      var names = { budget: "Counter-service budget", mixed: "Mixed counter and table service", splurge: "Splurge" };
      add("food", "Food: " + names[food], eq.toFixed(1).replace(".0", "") + " adult-equivalents × " + tripDays + " days × about " + money(base) + " (±" + Math.round(f.band * 100) + "%)", [base * (1 - f.band), base, base * (1 + f.band)].map(function (x) { return x * eq * tripDays; }), f.source);
    }

    /* checks */
    if (!tk.hopper && inp.parks.length > inp.days) warnings.push("You picked " + inp.parks.length + " parks for " + inp.days + " ticket day" + (inp.days > 1 ? "s" : "") + ". Add a day, or choose Park Hopper to visit more than one park a day.");
    if (inp.days > tripDays) warnings.push("You have more ticket days than days of your trip (" + tripDays + ").");
    if (inp.dest === "wdw" && inp.days >= 3 && inp.nights < 2) notes.push("A short stay with this many ticket days is a lot of parks per day.");

    var tot = { low: 0, typical: 0, high: 0 };
    lines.forEach(function (l) { tot.low += l.low; tot.typical += l.typical; tot.high += l.high; });
    function per(x, n) { return Math.round(x / n); }
    return {
      input: inp, destination: d.name, lines: lines, totals: tot, season: tk.season, warnings: warnings, notes: notes,
      perPerson: { low: per(tot.low, party), typical: per(tot.typical, party), high: per(tot.high, party) },
      perDay: { low: per(tot.low, tripDays), typical: per(tot.typical, tripDays), high: per(tot.high, tripDays) },
      party: party, tripDays: tripDays,
      excluded: ["airfare or driving", "airport or park transportation", "parking", "souvenirs and extras", "tips", "rental cars", "anything not listed above"]
    };
  }

  /* Share link: compact query string in the URL hash */
  var KEYS = { dest: "d", month: "m", nights: "n", adults: "a", kids: "k", infants: "i", days: "t", hotel: "h", offNightly: "o", rooms: "r", ll: "l", food: "f" };
  function encodeState(inp) {
    var q = Object.keys(KEYS).map(function (k) { return KEYS[k] + "=" + encodeURIComponent(inp[k]); });
    q.push("p=" + inp.parks.map(encodeURIComponent).join("~")); q.push("x=" + (inp.hopper ? 1 : 0));
    return q.join("&");
  }
  function decodeState(str) {
    var o = {}, raw = {};
    String(str || "").replace(/^[#?]/, "").split("&").forEach(function (kv) { var i = kv.indexOf("="); if (i > 0) { try { raw[kv.slice(0, i)] = decodeURIComponent(kv.slice(i + 1)); } catch (e) { /* ignore bad escape */ } } });
    Object.keys(KEYS).forEach(function (k) { if (raw[KEYS[k]] != null) o[k] = raw[KEYS[k]]; });
    if (raw.p) o.parks = raw.p.split("~").map(function (s) { try { return decodeURIComponent(s); } catch (e) { return s; } });
    o.hopper = raw.x === "1";
    return o;
  }

  function toText(prices, res, link) {
    var i = res.input, mo = new Date(i.month + "-15T12:00:00");
    var t = ["TRIP ESTIMATE, not an official Disney quote", res.destination + ", " + mo.toLocaleString("en-US", { month: "long", year: "numeric" }) + ", " + i.nights + " nights",
      i.adults + " adults, " + i.kids + " children (3 to 9), " + i.infants + " under 3", "Prices as of " + prices.meta.asOf, ""];
    res.lines.forEach(function (l) { t.push(l.label + ": " + money(l.low) + " / " + money(l.typical) + " / " + money(l.high) + "  (" + l.detail + ")"); });
    t.push("", "Total (low / typical / high): " + money(res.totals.low) + " / " + money(res.totals.typical) + " / " + money(res.totals.high),
      "Per person: " + money(res.perPerson.low) + " / " + money(res.perPerson.typical) + " / " + money(res.perPerson.high),
      "Per trip day: " + money(res.perDay.low) + " / " + money(res.perDay.typical) + " / " + money(res.perDay.high), "",
      "Not included: " + res.excluded.join(", ") + ".", "Unofficial fan project, not affiliated with Disney. Confirm every price on Disney's own booking pages.");
    if (link) t.push(link);
    return t.join("\n");
  }

  var api = { estimate: estimate, normalise: normalise, seasonIndex: seasonIndex, seasonName: seasonName, hotelPositions: hotelPositions, encodeState: encodeState, decodeState: decodeState, toText: toText, money: money };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.Estimator = api;
})(typeof window !== "undefined" ? window : globalThis);
