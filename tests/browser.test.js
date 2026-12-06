// Browser test: node tests/browser.test.js [url]   (needs puppeteer-core and Chrome; see README)
const puppeteer = require("puppeteer-core");
const URL_ = process.argv[2] || "http://localhost:8802/";
const wait = ms => new Promise(r => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.error("FAIL: " + m); } else console.log("ok   " + m); };
(async () => {
  const b = await puppeteer.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", headless: "new", args: ["--no-sandbox", "--disable-gpu"] });
  const p = await b.newPage(); await p.setViewport({ width: 1280, height: 900 });
  const errs = []; p.on("pageerror", e => errs.push(e.message)); p.on("console", m => m.type() === "error" && errs.push(m.text())); p.on("requestfailed", r => errs.push("reqfail " + r.url()));
  const text = s => p.$eval(s, e => e.textContent);
  const num = async s => parseInt((await text(s)).replace(/[^0-9]/g, ""), 10);
  const pick = async (sel, v) => { await p.select(sel, String(v)); await wait(80); };
  await p.goto(URL_, { waitUntil: "networkidle0" });
  await p.waitForSelector("html[data-ready]");

  ok((await text("h1")).includes("price range"), "page loads");
  ok((await text(".banner")).includes("not an official quote"), "estimate banner is visible");
  ok((await text(".foot")).toLowerCase().includes("not affiliated"), "unofficial note in the footer");
  ok((await p.$$("#srcList li")).length >= 8, "source list renders with checked dates");
  const t0 = await num("#rTypical"), lo0 = await num("#rLow"), hi0 = await num("#rHigh");
  ok(lo0 <= t0 && t0 <= hi0 && t0 > 1000, "default estimate has low <= typical <= high (" + lo0 + "/" + t0 + "/" + hi0 + ")");
  ok((await p.$$("#rRows tr")).length >= 4, "itemized rows render");

  await pick("#nights", 8); ok((await num("#rTypical")) > t0, "more nights raises the total");
  await pick("#kids", 0); const noKids = await num("#rTypical"); await pick("#kids", 3); ok((await num("#rTypical")) > noKids, "more kids raises the total");
  await pick("#hotel", "allstar-sports"); const cheap = await num("#rTypical"); await pick("#hotel", "polynesian"); ok((await num("#rTypical")) > cheap * 1.3, "deluxe resort costs far more than value");
  await pick("#hotel", "off"); ok(await p.$eval("#offWrap", e => !e.hidden), "own-budget picker shows for an outside hotel");
  await pick("#hotel", "none"); ok(await p.$eval("#roomsWrap", e => e.hidden), "rooms hidden with no hotel");
  await pick("#hotel", "pop");

  await pick("#days", 1); ok(await p.$eval("#hopper", e => e.disabled), "Park Hopper disabled for a 1-day WDW ticket");
  await pick("#days", 4);
  const before = await num("#rTypical"); await p.click("#hopper"); await wait(80);
  ok((await num("#rTypical")) > before && (await p.$eval("#hopper", e => e.getAttribute("aria-checked"))) === "true", "Park Hopper toggle adds cost");
  await p.click("#parkChips .chip:nth-child(3)"); await wait(80);
  ok((await p.$$("#parkChips .chip.on")).length === 3, "park chips toggle");
  await p.click("#hopper"); await pick("#days", 1); await wait(80);
  ok((await text("#rWarn")).includes("parks for 1 ticket day"), "warns when too many parks for the days");
  await pick("#days", 4);

  await pick("#month", "2027-08"); const aug = await num("#rTypical"); await pick("#month", "2026-12"); ok((await num("#rTypical")) > aug, "December costs more than August");
  await pick("#ll", "all"); ok((await text("#rRows")).includes("Lightning Lane"), "Lightning Lane line appears");
  await pick("#food", "quick"); ok((await text("#rRows")).includes("Quick-Service Dining Plan"), "dining plan line appears");
  const link = await p.evaluate(() => location.href); ok(link.includes("#d=wdw"), "choices are written to the URL hash");

  // Disneyland
  await p.click('.dcard[data-dest="dlr"]'); await wait(120);
  ok((await text("#rTitle")).includes("Disneyland Resort"), "switching to Disneyland updates the estimate");
  ok((await p.$$eval("#month option", o => o.length)) === 9, "Disneyland offers only months covered by its ticket calendar");
  ok(!(await text("#food")).includes("Dining Plan"), "no dining plan option at Disneyland");
  ok((await p.$$eval("#hotel optgroup option", o => o.map(x => x.textContent)).then(a => a.some(x => x.includes("Grand Californian")))), "Disneyland hotels listed");

  // share link reload
  await pick("#nights", 6); await pick("#adults", 3);
  const dl = await p.evaluate(() => location.href), total = await num("#rTypical");
  await p.goto("about:blank"); await p.goto(dl, { waitUntil: "networkidle0" }); await p.waitForSelector("html[data-ready]");
  ok((await num("#rTypical")) === total && (await text("#rTitle")).includes("6 nights"), "share link restores the same estimate");

  // buttons
  await p.evaluate(() => { window.__c = ""; Object.defineProperty(navigator, "clipboard", { value: { writeText: t => { window.__c = t; return Promise.resolve(); } }, configurable: true }); });
  await p.click("#copyBtn"); await p.waitForFunction("window.__c.length>0");
  const copied = await p.evaluate(() => window.__c); ok(copied.startsWith("TRIP ESTIMATE, not an official Disney quote") && copied.includes("Total (low / typical / high)"), "Copy summary copies an itemized text estimate");
  await p.click("#linkBtn"); await wait(80); ok((await p.evaluate(() => window.__c)).includes("#d=dlr"), "Copy share link copies the link");
  await p.click("#quoteMenu summary"); await wait(80);
  const hrefs = await p.$$eval("#quoteLinks a", a => a.map(x => x.href + "|" + x.target + "|" + x.rel));
  ok(hrefs.length === 3 && hrefs.every(h => /^https:\/\/disneyland\.disney\.go\.com\//.test(h) && h.includes("_blank") && h.includes("noopener")), "official quote links go to Disneyland's own site, in a new tab");

  // print
  await p.emulateMediaType("print"); await wait(100);
  ok(await p.$eval("#trip", e => getComputedStyle(e).display === "none") && await p.$eval(".top", e => getComputedStyle(e).display === "none"), "print layout hides the form and header");
  ok(await p.$eval(".panel", e => getComputedStyle(e).display !== "none") && await p.$eval(".method", e => getComputedStyle(e).display !== "none"), "print layout keeps the estimate and sources");
  await p.pdf({ path: "/tmp/disney-print.pdf", format: "Letter" }); await p.emulateMediaType("screen");

  // mobile
  await p.setViewport({ width: 390, height: 844 });
  await p.goto(URL_, { waitUntil: "networkidle0" }); await p.waitForSelector("html[data-ready]");
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), "no horizontal scroll on a phone");

  ok(errs.length === 0, "no console or page errors" + (errs.length ? ": " + errs.join(" | ") : ""));
  await b.close(); process.exit(fails ? 1 : 0);
})();
