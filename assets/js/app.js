/* Disney Trip Estimator UI. Reads data/prices.json, renders dropdowns, calls Estimator.estimate on every change. */
(function () {
  "use strict";
  var E = window.Estimator, $ = function (s) { return document.querySelector(s); };
  var prices, state, MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

  function el(tag, props, kids) {
    var n = document.createElement(tag);
    Object.keys(props || {}).forEach(function (k) { if (k === "text") n.textContent = props[k]; else if (k === "class") n.className = props[k]; else n.setAttribute(k, props[k]); });
    [].concat(kids || []).forEach(function (c) { if (c != null) n.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return n;
  }
  function monthLabel(m) { return MONTH_NAMES[parseInt(m.slice(5, 7), 10) - 1] + " " + m.slice(0, 4); }
  function range(a, b) { var o = []; for (var i = a; i <= b; i++) o.push(i); return o; }
  function fill(sel, items, value) {
    sel.textContent = "";
    items.forEach(function (it) { var o = el("option", { value: it.v, text: it.t }); if (String(it.v) === String(value)) o.selected = true; sel.appendChild(o); });
  }
  function toast(msg) { var t = $("#toast"); t.textContent = msg; t.classList.add("on"); clearTimeout(toast.h); toast.h = setTimeout(function () { t.classList.remove("on"); }, 2200); }
  function copy(text, ok) {
    var done = function () { toast(ok); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, function () { toast("Copy blocked by the browser. Select the text instead."); });
    else { var ta = el("textarea", { style: "position:fixed;opacity:0" }); ta.value = text; document.body.appendChild(ta); ta.select(); try { document.execCommand("copy"); done(); } catch (e) { toast("Copy blocked by the browser."); } ta.remove(); }
  }

  function defaults() {
    return { dest: "wdw", month: prices.wdw.months[0], nights: 5, adults: 2, kids: 2, infants: 0, parks: ["Magic Kingdom", "EPCOT"], days: 4, hopper: false, hotel: "pop", offNightly: 1, rooms: "auto", ll: "none", food: "mixed" };
  }

  function buildDest() {
    var g = $("#destGrid"); g.textContent = "";
    [["wdw", "Walt Disney World", "Orlando, Florida · 4 parks"], ["dlr", "Disneyland Resort", "Anaheim, California · 2 parks"]].forEach(function (d) {
      var b = el("button", { type: "button", class: "dcard", role: "radio", "data-dest": d[0], "aria-checked": "false" }, [el("b", { text: d[1] }), el("span", { text: d[2] })]);
      b.addEventListener("click", function () { if (state.dest === d[0]) return; var keep = { nights: state.nights, adults: state.adults, kids: state.kids, infants: state.infants }; state = Object.assign(defaultsFor(d[0]), keep); render(); });
      g.appendChild(b);
    });
  }
  function defaultsFor(dest) {
    var d = prices[dest];
    return { dest: dest, month: d.months[0], nights: 4, adults: 2, kids: 2, infants: 0, parks: [d.parks[0]], days: 3, hopper: false, hotel: d.resorts[0].id, offNightly: 1, rooms: "auto", ll: "none", food: "mixed" };
  }

  function buildForm() {
    var d = prices[state.dest], N = E.normalise(prices, state); state = N;
    document.querySelectorAll(".dcard").forEach(function (b) { var on = b.getAttribute("data-dest") === N.dest; b.classList.toggle("on", on); b.setAttribute("aria-checked", on); });
    fill($("#month"), d.months.map(function (m) { return { v: m, t: monthLabel(m) }; }), N.month);
    fill($("#nights"), range(1, 21).map(function (n) { return { v: n, t: n + (n === 1 ? " night" : " nights") }; }), N.nights);
    fill($("#adults"), range(1, 10).map(function (n) { return { v: n, t: n }; }), N.adults);
    fill($("#kids"), range(0, 8).map(function (n) { return { v: n, t: n }; }), N.kids);
    fill($("#infants"), range(0, 4).map(function (n) { return { v: n, t: n }; }), N.infants);
    var maxDays = N.dest === "wdw" ? 6 : 5;
    fill($("#days"), range(1, maxDays).map(function (n) { return { v: n, t: n + (n === 1 ? " day" : " days") }; }), N.days);
    var chips = $("#parkChips"); chips.textContent = "";
    d.parks.forEach(function (p) {
      var on = N.parks.indexOf(p) > -1, b = el("button", { type: "button", class: "chip" + (on ? " on" : ""), "aria-pressed": on, text: p });
      b.addEventListener("click", function () { var s = state.parks.slice(), i = s.indexOf(p); if (i > -1) { if (s.length > 1) s.splice(i, 1); } else s.push(p); state.parks = s; render(); });
      chips.appendChild(b);
    });
    var hop = $("#hopper"), noHop = N.dest === "wdw" && N.days === 1;
    hop.disabled = noHop; hop.setAttribute("aria-checked", N.hopper && !noHop); hop.classList.toggle("on", N.hopper && !noHop);
    $("#hopperText").textContent = noHop ? "Starts at 2 days" : N.hopper ? "On: any park, any time" : "Off: one park per day";

    var hs = $("#hotel"); hs.textContent = "";
    var tiers = {}; d.resorts.forEach(function (r) { (tiers[r.tier] = tiers[r.tier] || []).push(r); });
    Object.keys(tiers).forEach(function (t) {
      var og = el("optgroup", { label: t + (N.dest === "wdw" ? " resorts" : "s") });
      tiers[t].forEach(function (r) { og.appendChild(el("option", { value: r.id, text: r.name + " · $" + r.range[0] + " to $" + r.range[1] + " a night" })); });
      hs.appendChild(og);
    });
    var og2 = el("optgroup", { label: "Other" }); og2.appendChild(el("option", { value: "off", text: "A hotel outside Disney (my own budget)" })); og2.appendChild(el("option", { value: "none", text: "No hotel (day trip or staying with someone)" })); hs.appendChild(og2);
    hs.value = N.hotel;
    $("#offWrap").hidden = N.hotel !== "off"; $("#roomsWrap").hidden = N.hotel === "none";
    fill($("#offNightly"), d.offProperty.nightly.map(function (v, i) { return { v: i, t: "$" + v + " a night" }; }), N.offNightly);
    fill($("#rooms"), [{ v: "auto", t: "Auto (4 guests per room)" }].concat(range(1, 6).map(function (n) { return { v: n, t: n + (n === 1 ? " room" : " rooms") }; })), N.rooms);
    var ll = d.lightning, llTxt = N.dest === "wdw" ? "about $" + ll.range[0] + " to $" + ll.range[1] : "from $" + ll.low;
    fill($("#ll"), [{ v: "none", t: "No, I'll use standby lines" }, { v: "half", t: "Yes, on half my park days (" + llTxt + " each)" }, { v: "all", t: "Yes, every park day (" + llTxt + " each)" }], N.ll);
    var food = [];
    if (N.dest === "wdw") food.push({ v: "quick", t: "Quick-Service Dining Plan (resort package)" }, { v: "full", t: "Disney Dining Plan (resort package)" });
    food.push({ v: "budget", t: "Budget: mostly counter service (about $" + d.food.budget + " a day)" }, { v: "mixed", t: "Mixed: counter and some table service (about $" + d.food.mixed + ")" }, { v: "splurge", t: "Splurge: lots of table service (about $" + d.food.splurge + ")" }, { v: "none", t: "Leave food out" });
    fill($("#food"), food, N.food);
    var season = N.dest === "wdw" ? E.seasonName(prices, N.month) : null;
    $("#monthHint").textContent = N.dest === "wdw" ? "We treat " + monthLabel(N.month) + " as a " + season + " month for prices. Disney sets prices date by date." : "Disneyland's ticket calendar is published through summer 2027, so only those months are listed.";
    $("#ticketHint").textContent = N.dest === "wdw" ? "Children ages 3 to 9 get the child price. Under 3 is free." : "Multi-day tickets are fixed prices. One-day prices follow a tier calendar. Park reservations are required for ages 3 and up.";
    $("#foodHint").textContent = N.dest === "wdw" ? "Dining plans are only sold with a Disney resort stay." : "Disneyland has no dining plan, so food is a cash budget.";
  }

  function renderResult() {
    var r = E.estimate(prices, state), M = E.money;
    var mo = monthLabel(r.input.month);
    $("#rTitle").textContent = r.destination + " · " + mo + " · " + r.input.nights + " nights · " + r.party + " guests";
    $("#rTypical").textContent = M(r.totals.typical); $("#rLow").textContent = M(r.totals.low); $("#rHigh").textContent = M(r.totals.high);
    var span = Math.max(1, r.totals.high - r.totals.low), pos = r.totals.high === r.totals.low ? 50 : (r.totals.typical - r.totals.low) / span * 100;
    $("#rBar").style.left = pos + "%";
    $("#rPP").textContent = M(r.perPerson.typical); $("#rPPr").textContent = M(r.perPerson.low) + " to " + M(r.perPerson.high);
    $("#rPD").textContent = M(r.perDay.typical); $("#rPDr").textContent = M(r.perDay.low) + " to " + M(r.perDay.high);
    var w = $("#rWarn"); w.textContent = ""; r.warnings.forEach(function (t) { w.appendChild(el("li", { text: t })); });
    var rows = $("#rRows"); rows.textContent = "";
    r.lines.forEach(function (l) {
      rows.appendChild(el("tr", {}, [el("td", {}, [el("b", { text: l.label }), el("small", { text: l.detail })]), el("td", { text: M(l.low) }), el("td", { class: "typ", text: M(l.typical) }), el("td", { text: M(l.high) })]));
    });
    var foot = $("#rFoot"); foot.textContent = "";
    foot.appendChild(el("tr", {}, [el("th", { text: "Total" }), el("th", { text: M(r.totals.low) }), el("th", { class: "typ", text: M(r.totals.typical) }), el("th", { text: M(r.totals.high) })]));
    var n = $("#rNotes"); n.textContent = ""; r.notes.forEach(function (t) { n.appendChild(el("li", { text: t })); });
    $("#rExcl").textContent = "Not included: " + r.excluded.join(", ") + ".";
    var q = $("#quoteLinks"); q.textContent = ""; var L = prices[r.input.dest].officialLinks;
    [["Tickets", L.tickets], ["Hotels and resorts", L.hotel], L.package ? ["Vacation packages", L.package] : null].forEach(function (x) { if (x) q.appendChild(el("a", { href: x[1], target: "_blank", rel: "noopener noreferrer", text: x[0] + " on " + (r.input.dest === "wdw" ? "disneyworld.disney.go.com" : "disneyland.disney.go.com") })); });
    window.__result = r;
    return r;
  }

  function shareLink() { return location.href.split("#")[0] + "#" + E.encodeState(state); }
  function render() {
    buildForm(); var r = renderResult();
    try { history.replaceState(null, "", "#" + E.encodeState(state)); } catch (e) { /* file:// */ }
    return r;
  }

  function wire() {
    var map = { month: "month", nights: "nights", adults: "adults", kids: "kids", infants: "infants", days: "days", hotel: "hotel", offNightly: "offNightly", rooms: "rooms", ll: "ll", food: "food" };
    Object.keys(map).forEach(function (k) { $("#" + k).addEventListener("change", function (e) { state[k] = e.target.value; render(); }); });
    $("#hopper").addEventListener("click", function () { state.hopper = !state.hopper; render(); });
    $("#copyBtn").addEventListener("click", function () { copy(E.toText(prices, window.__result, shareLink()), "Summary copied"); });
    $("#linkBtn").addEventListener("click", function () { copy(shareLink(), "Share link copied"); });
    $("#printBtn").addEventListener("click", function () { window.print(); });
    document.addEventListener("click", function (e) { var m = $("#quoteMenu"); if (m.open && !m.contains(e.target)) m.open = false; });
    window.addEventListener("hashchange", function () { if (location.hash.length > 1) { state = Object.assign(defaults(), E.decodeState(location.hash)); render(); } });
  }

  function renderSources() {
    $("#asOf").textContent = new Date(prices.meta.asOf + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
    var ul = $("#srcList"); ul.textContent = "";
    prices.sources.forEach(function (s) {
      ul.appendChild(el("li", {}, [el("a", { href: s.url, target: "_blank", rel: "noopener noreferrer", text: s.name }), el("small", { text: " checked " + s.checked + " · " + s.used })]));
    });
  }

  fetch("data/prices.json").then(function (r) { return r.json(); }).then(function (p) {
    prices = p; renderSources(); buildDest();
    state = Object.assign(defaults(), location.hash.length > 1 ? E.decodeState(location.hash) : {});
    if (location.hash.length > 1 && E.decodeState(location.hash).dest) { /* decoded state already includes dest */ }
    wire(); render(); document.documentElement.setAttribute("data-ready", "1");
  }).catch(function (e) {
    var m = $("#result"); m.textContent = "Could not load data/prices.json. If you opened this file directly, serve the folder with a local web server instead (python3 -m http.server).";
    console.error(e);
  });
})();
