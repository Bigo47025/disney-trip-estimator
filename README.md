<div align="center">

<a href="https://bigo47025.github.io/disney-trip-estimator/"><img src="docs/hero.png" alt="Disney Trip Estimator screenshot" width="100%"></a>

# Disney Trip Estimator

**Click through park, hotel, tickets and food, and get a low, typical and high trip estimate.**

<a href="https://bigo47025.github.io/disney-trip-estimator/"><img alt="Live demo" src="https://img.shields.io/badge/Live_demo-open-6366f1?style=for-the-badge&logo=githubpages&logoColor=white"></a>
<img alt="JavaScript" src="https://img.shields.io/badge/JavaScript-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black">
<a href="LICENSE"><img alt="MIT License" src="https://img.shields.io/badge/License-MIT-3fb950?style=for-the-badge"></a>

### [Open the live app →](https://bigo47025.github.io/disney-trip-estimator/)

</div>

**Pick, click, get a price range.** An unofficial vacation estimator for Walt Disney World and Disneyland. Choose the destination, month, nights, party, parks, tickets, hotel and food from dropdowns and chips. You get an itemized estimate with **low, typical and high** totals, **per person** and **per trip day**. A button then takes you to Disney's own site for the real quote.

> **This is an estimate, not an official quote.** It is an unofficial fan project, not affiliated with, endorsed by, or connected to The Walt Disney Company or its parks. "Walt Disney World", "Disneyland" and resort names are trademarks of their owners and appear only so you can tell which place an estimate is for. No Disney logos or artwork are used. Prices come from a dated public table (see [Sources](#sources)) and Disney sets real prices date by date, so always confirm on Disney's own pages.

## Features

- **Click-only inputs**: destination, month, nights, adults, kids (3 to 9), under 3, parks, ticket days, Park Hopper, hotel (all 17 Walt Disney World resorts and the 3 Disneyland hotels, or your own outside-hotel budget), rooms, Lightning Lane Multi Pass, and dining plan or food budget.
- **Itemized estimate**: tickets (adult and child, with sales tax where Disney's pages and Florida law make it known), hotel with tax, Lightning Lane, food. Each line shows low, typical and high.
- **Totals** with a range bar, plus **per person** and **per trip day**.
- **Sanity warnings**: more parks than ticket days, more ticket days than trip days, a dining plan without a Disney resort, a hotel that is too small for the party.
- **Copy summary**, **Print**, **Copy share link** (your choices live in the URL hash, nothing is stored or sent) and **Get official quote**, which opens Disney's own ticket, hotel or package pages in a new tab.
- **Honest labelling** everywhere: the "estimate, not official" banner, a "not included" line (airfare, parking, transportation, souvenirs, tips) and the full source list on the page.

![Itemized estimate for a Walt Disney World family trip](docs/screenshots/estimate.png)

| Disneyland | On a phone |
|---|---|
| ![Disneyland estimate](docs/screenshots/disneyland.png) | ![Mobile layout](docs/screenshots/mobile.png) |

## How it works

### How the estimate is made

Disney publishes ticket and hotel prices as ranges across dates, not one price. To turn a range into three numbers we use a simple, documented model:

- **Season index.** The monthly average nightly rates for two benchmark resorts (Pop Century and Caribbean Beach, 2026) are normalised and averaged into a 0 to 1 index per calendar month. December is the peak, January and summer are the quietest. See `seasonIndex()` in [`assets/js/estimator.js`](assets/js/estimator.js).
- **Walt Disney World tickets.** The index picks value, regular or peak. Each has a low, typical and high position inside Disney's published range. Real quotes seen in September 2026 sat at roughly 72% (October) and 88% (late December) of the 3-day range, which is where the regular and peak positions come from.
- **Walt Disney World hotels.** Same index, mapped onto the 10% to 70% part of each resort's low-to-high range, which is where the monthly averages actually fall. Low and high are ±0.2 around that point.
- **Disneyland.** Multi-day tickets are fixed prices. One-day tickets follow Disney's tier calendar (tier 0 to 6), so low, typical and high are three tiers for your month. Hotels use the 15%, 50% and 85% points of the published range.
- **Food.** Per-adult-per-day cash estimates with a ±15% band. Kids ages 3 to 9 count as 60% of an adult. **That share, and the Disneyland "splurge" figure, are our assumptions.** Dining plan prices are Disney's 2026 per-night prices.

This is a simplification. A particular date can be above or below the "high" shown.

## Tech

- JavaScript
- JSON data
- No build step, no framework, no server: static files on GitHub Pages

## Run locally

```sh
git clone https://github.com/Bigo47025/disney-trip-estimator.git
cd disney-trip-estimator
```

### Run it

A static site with no build step. `data/prices.json` is loaded with `fetch`, so use a local server rather than opening the file directly.

```bash
python3 -m http.server 8000   # then open http://localhost:8000
```

### Tests

```bash
node tests/estimator.test.js          # 21 unit tests for the estimate math and the price table, no install needed
npm i puppeteer-core                  # for the browser test, plus a local Chrome
node tests/browser.test.js http://localhost:8000/
```

The unit tests check that every source id exists, every range is low-to-high, low ≤ typical ≤ high for every line across both destinations and every month, tax and room maths, Park Hopper rules, the Disneyland tier logic, dining-plan rules, input clamping and the share-link round trip. A real September 2026 quote is used as a sanity bound. The browser test drives the dropdowns, chips and toggles, the Disneyland switch, share-link restore, the copy buttons, the official-quote links, the print layout, a phone-width layout and console errors.

## Project structure

```text
disney-trip-estimator/
├── assets/
│   ├── css/  # styles
│   │   └── styles.css  # The page and print stylesheet.
│   ├── img/  # icons and images
│   │   └── icon.svg
│   └── js/  # app code
│       ├── app.js  # The interface: renders the options and the itemized result.
│       └── estimator.js  # The estimate math. No DOM, so it also runs in Node.
├── data/  # data files the app reads
│   └── prices.json  # The dated price table and the source list.
├── docs/
│   ├── screenshots/  # screenshots used in this README
│   │   ├── disneyland.png
│   │   ├── estimate.png
│   │   ├── mobile.png
│   │   ├── overview.png
│   │   └── sources.png
│   ├── hero.png  # README hero image
│   └── social-preview.png  # 1280×640 link preview image
├── tests/  # Unit and browser tests.
│   ├── browser.test.js
│   └── estimator.test.js
├── index.html  # the page (GitHub Pages serves it from the repo root)
├── LICENSE  # MIT
└── README.md
```

## Credits and sources

### Sources

All numbers live in [`data/prices.json`](data/prices.json), dated **2026-12-06**, with a `source` list per section and the date each source was checked.

| Source | What it supplies | Checked |
|---|---|---|
| GoParkDay, Walt Disney World ticket ranges | WDW 1 to 6 day tickets, Park Hopper, by park | 2026-11-17 |
| Orlando Scout, sample ticket quotes | Sanity check of real quotes inside the range | 2026-09-22 |
| The Happiest Planner, WDW resort ranges | Standard-room nightly low and high, before tax | 2026-10-12 |
| Globetrotting, 2026 monthly average WDW rates | Season index | 2026-12-06 |
| Disney planDisney answer and WDW News Today | 2026 dining plan prices | 2026-01-24 |
| Thrill Data, Magical Blueprint, Eat Sleep Disney | WDW Lightning Lane Multi Pass range | 2026-12-06 |
| RopeDrop Planner | Food budgets, Disneyland ticket tier calendar | 2026-12-06 |
| [Disneyland official ticket FAQ](https://disneyland.disney.go.com/faq/tickets/ticket-prices/) | Disneyland 1-day tiers and multi-day prices | 2026-12-06 |
| [Disneyland official Lightning Lane FAQ](https://disneyland.disney.go.com/faq/lightning-lane-passes/cost/) | Multi Pass starts at $35 | 2026-12-06 |
| Disney Park Nerds | Disneyland hotel ranges, Anaheim tax | 2026-08-28 |
| Castle Guide and Daps Magic | Cross-check only (their hotel ranges differ) | 2026-12-06 |

Nothing is scraped from Disney at run time. Prices were read from the sources above by hand and **can go stale**. Update `data/prices.json` and the `asOf` date to refresh.

Known gaps: Disneyland tax on tickets is not stated on Disney's pages, so none is added; Disneyland tickets after August 2027 are not listed because the tier calendar is not published that far; extra-person room charges, parking, resort fees and Genie-style add-ons that are not Lightning Lane Multi Pass are not modelled.

## License

Released under the [MIT License](LICENSE).

MIT. See [LICENSE](LICENSE).
