# Eval round 1

Judge run on commit a894d3e. `docs/evals.md` blob f1722649174ac5a0f7377a3efbb7f45aa88d2621 (confirmed). I ran `npm ci && npm run build` and served `out/`. I graded from the check text, not from `checks/quick.mjs`. I read the script first; it matches the builder's report on E11 and misses the fails listed below for E7, E26, SEC3, WR1 and WR2.

Network: sec.gov and data.sec.gov were reachable (User-Agent `stock-picker-judge contact@example.com`, under 10 requests a second). Every other host returns 403 from the sandbox proxy.

Row rule: MDLN (E11 fail) and SEZL (E7 fail) are left out of the evidence for every other check. No verdict changes without them.

Result: 29 passed of 39 graded.

## Scorecard

| ID | verdict | evidence |
|---|---|---|
| E1 | pass | 1440x900: run date y 7-27, notice y 8-25, funnel y 405-427, board rows end y 618, `scrollHeight` 900 (screenshot checked). |
| E2 | pass | Universe 35. Step 1: 35 − 23 = 12. Step 2: 12 − 0 = 12. Step 3: 12 − 0 = 12. Step 4: 12 − 0 = 12. Survivors equal previous survivors minus cuts. No duplicates. |
| E3 | pass | 23 cuts, all in `rules.json`, one sentence each, each with a source link. Rendered on `/step/1/`. No `3-RANK` cuts exist (12 ranked, 15 allowed). |
| E4 | pass | 12 picks. |
| E5 | pass | Run file: every ok figure on all 12 picks carries a link and an as-of date. Rendered pick pages show both (LLY read in full). Step 3 scores are not figures (spec §1 Figure). |
| E6 | can't-tell | Sampled LLY, HOOD, ADMA: 46 unique links. All 30 sec.gov links return 200. The 16 non-sec.gov links (google.com, statmuse.com, trialfriend.com, news sites) are blocked by the sandbox proxy (403 on CONNECT), so I could not test them. |
| E7 | fail | See fails. 24 sampled figures across 8 picks matched companyfacts within 1% (18 direct, 6 YTD differences that also match). Reading the pick data found SEZL revenue wrong for 4 years. |
| E8 | pass | Click 1: landing row opens `/pick/LLY/` (tested at 0, 300, 1000 ms after load). Click 2: a cited sec.gov or web source link (60 on the page). |
| E9 | pass | 12 of 12 pick pages: 2 sentence thesis, 9 scores in 1 to 10, revenue chart and margin chart over FY2021-FY2025, risks, catalysts tagged 0-12 months, 1-3 years or 3+ years. Gaps in the margin series are in UNCOVERED. |
| E10 | can't-tell | No rule in `rules.json` has `data_needed` none (28 web search, 21 EDGAR, 7 price page), so the first case never occurs. Shown and correct: 14 `not_checked` (PEG, Biotech/Pharma) and 169 `data_missing`; neither passes or cuts; both labelled on the step pages. |
| E11 | fail | See fails. MDLN. |
| E12 | pass | Scanned all commits and `out/`. No `sk-ant-`, no Bearer token, no 32+ character KEY/TOKEN/SECRET value, no private key, no `SEC_USER_AGENT` or `FINNHUB_API_KEY` value. `.env.example` has an empty `SEC_USER_AGENT=`. Hits are regex text in `checks/quick.mjs` and docs. |
| E13 | pass | 79 pages loaded in Chromium: zero requests to any origin except the local server. |
| E14 | pass | "Not investment advice" present on all 79 exported pages (incl. 404 and `_not-found`). |
| E15 | pass | 390 px: `scrollWidth` equals `clientWidth` on all 79 pages. |
| E16 | pass | With reduced motion: 0 running animations, 0 transition or animation styles, 0 DOM mutations after load on landing, a pick page and a step page. Without it: 1367 mutations on landing, 244 on `/pick/LLY/`. |
| E17 | pass | 56 of 56 rules on `/method/` with id, text matching `rules.json` and `hedge-fund-stock-picker-logic.md` verbatim (whitespace normalised), gloss 20 words or fewer. |
| E18 | can't-tell | The build never shows a thin funnel. Only the synthetic `test/fixtures/thin-funnel.json` (tickers SYN01..) exists: `status` stopped, `stop.reason` "too few survivors" (8 after Step 2), `rules_sha256` equals `rules.json`; `validate-run` exits 2. `run-picks.md` says never write a stopped run to `runs/`. |
| E19 | pass | 35 of 35 stocks have one category and the test met. SIC 2834/2836/8731 map to Biotech/Pharma. Growth CAGR >25% and Value "none met" are logged. "AI share not disclosed" is logged for non-biotech. (SEZL's CAGR input is wrong, see E7.) |
| E20 | pass | 266 judgement states: 264 pass, 2 fail. Both fails (EXEL, TGTX `1b-BIO-PIPELINE`) cite a source. Each pass cites a source or says "no evidence of failure found" with a query. |
| E21 | pass | `runs/` holds one file. Site shows its date. No `runs/*.json` in `out/`. No older run linked. |
| E22 | pass | One cut on an OR rule (KTOS `1b-VAL-ROIC`), both branches fail. No OR-rule state is fail with a passing branch. |
| E23 | pass | Order is mean, Financial Quality, ticker. Three-way tie at 6.778 resolves SEZL (8), HOOD (7), PTCT (6). No tie at 15th exists (12 ranked). |
| E24 | pass | All 35 Universe companies: submissions show Nasdaq or NYSE, ticker match, CIK match, at least 1 10-K. |
| E25 | pass | LLY 1424.07 ÷ 30.81 = 46.22 (shown 46.22). NBIX 174.66 ÷ 6.74 = 25.91 (25.91). UTHR 565.24 ÷ 26.49 = 21.34 (21.34). Quarterly EPS match companyfacts. |
| E26 | fail | See fails. |
| E27 | pass | 12 of 12 prices: google.com plus statmuse.com, values identical (0.00% apart). I could not open the pages (blocked), so this grades the recorded values. |
| E28 | pass | 1112 EDGAR-sourced or EDGAR-derived nodes link only to sec.gov. The 5 ratio nodes with other hosts are price-based PEG (price plus EDGAR). No Yahoo or yfinance link in `out/` or the run. |
| E29 | pass | All 12 picks: the newest filing used in market cap and ratios equals the latest 10-K or 10-Q in submissions filed before 2026-12-05 (LLY 10-Q 2026-10-29, NBIX 2026-11-02, UTHR 2026-11-04, and 9 more). |
| E30 | pass | Clock set 30 days after the run date: 0 of 77 pages show the label. 31 days: 77 of 77 show "Data as of 2026-12-05, 31 days old". 32 days: label shows 32. Normal rebuild: label absent. |
| E31 | pass | "Prices are closes from the run date, not live prices." on all 79 pages. |
| SEC1 | pass | No secret in any commit (same scan as E12). Only `research@example.com` in the old Streamlit files. No `.env` tracked. |
| SEC2 | pass | `npm audit`: 0 vulnerabilities at head (0 high, 0 critical). `main` does not exist in the repo, so there is no baseline; nothing new is possible. |
| SEC3 | fail | See fails. |
| SEC4 | pass | No email, absolute path or key in `out/`. 404 page is generic. `generated_by` (contains `app/stock-picker/...`) stays in the run file and is not rendered. |
| SEC5 | n/a | Owner: not relevant. |
| SEC6 | supervisor | Graded by the supervisor. |
| SEC7 | can't-tell | No live preview. Config: `vercel.json` sets HSTS, a CSP with `frame-ancestors 'none'`, X-Frame-Options DENY and Permissions-Policy on `/(.*)`. The CSP allows `'unsafe-inline'` scripts. The live response is untested. |
| SEC8 | n/a | Owner: not relevant. |
| SEC9 | n/a | Owner: not relevant. |
| SEC10 | pass | `package-lock.json` committed. No package has an install script. No GitHub Actions in the repo. |
| WR1 | fail | See fails. |
| WR2 | fail | See fails. |

## Fails

E7 | 20 EDGAR figures match companyfacts for the same period within 1% | Sample of 24: all match. Full read: SEZL revenue FY2022 11.96M, FY2023 60.63M, FY2024 139.40M, FY2025 235.88M; companyfacts `Revenues` for the same periods is 125.57M, 159.36M, 271.13M, 450.28M (differences 90%, 62%, 49%, 48%). The run used `RevenueFromContractWithCustomerExcludingAssessedTax` for FY2022-25 and `Revenues` for FY2021 (114.82M), so the chart shows revenue falling from 114.8M to 12.0M. SEZL net margin divides by the smaller figure. The same revenue feeds the SEZL Growth test (170.19% CAGR). Other 11 picks: all 5 years use the largest revenue tag. | `runs/2026-12-05.json` SEZL `financials[*].revenue.concept`; `https://data.sec.gov/api/xbrl/companyfacts/CIK0001662991.json`; `/pick/SEZL/` | data

E11 | Every Universe stock under 12 months from first trade date is cut citing `1b-HYPE-IPO` | MDLN (first 424B4 filed 2025-12-18, 352 days before run date): `1b-HYPE-IPO` state is fail, but the cut cites `1b-VAL-REVG`. `1b-VAL-NDEBITDA` and `1b-PTR-HISTORY` also fail on MDLN and are not the cut rule. The `/step/1/` page shows MDLN cut on revenue growth with "the stock did not trade 12 months before the run date" inside the reason. | `runs/2026-12-05.json` steps[0].cuts MDLN; steps[0].rule_states.MDLN["1b-HYPE-IPO"]; `/step/1/` | spec (the spec cuts a stock on "one rule" and does not say which one when several fail; the run took the first in order, and E11 needs the hype id)

E26 | Every price on every page is the last-trading-day close (2026-12-04) and shows that date | Prices from other dates appear on `/step/1/` and the per-stock pages: CRDO "69.01 USD on 2024-12-04", INOD "45.66 USD on 2024-12-04", FSLR "201.57 USD on 2024-12-04", TER "52-week low is 182.16 USD" (no date). Pick pages label the 52-week low and high "close of 2026-12-04" though they are not that day's close. | `/step/1/`, `/step/1/CRDO/`, `/step/1/INOD/`, `/step/1/FSLR/`, `/step/1/TER/`; `/pick/LLY/` 52-WEEK LOW | spec (E26 says every price; the allow-fold tests in the method need a year-ago price)

SEC3 | No env var name, outbound host or third-party script the spec does not name | `checks/fake-clock.mjs:3` reads `FAKE_CLOCK_SHIFT_MS`. The spec names only `SEC_USER_AGENT` (and `FINNHUB_API_KEY`, unused). Outbound hosts in code are only data.sec.gov and www.sec.gov. The site loads no third-party script. The variable is test-only and never reaches the site. | `checks/fake-clock.mjs:3` | code

WR1 | No sentence of 2 or 3 words outside a heading | Footer text "Run date 2026-12-05." is a 3-word sentence. It is the first sentence of the footer paragraph on 79 of 79 pages. No em dash, "not X, but Y", "lands", "hit harder", "in the room", "that's exactly", "in a world where", or sentence starting "That" or "And" found on any page. | `/` footer, `/404/` footer, every page | UI

WR2 | Plain, complete sentences; no internal tool names | (1) All 12 pick pages, AVERAGE DAILY VOLUME: "ADV is computed only from quote pages ... so it cannot carry the EDGAR link validate-run.mjs requires of a derived ratio; Step 1 recorded 44.4 million USD for 1b-LIQ-ADV." (internal script name; a visitor cannot use it). (2) 14 biotech per-stock pages (`/step/1/<ticker>/`) show the raw text "Thresholds_by_category gives not_checked for Biotech/Pharma." (3) 7 cut reasons on `/step/1/` and per-stock pages use the invented term "allow fold" ("so the allow fold does not apply") for CRDO, INOD, FSLR, MDLN, TER and others. (4) "(two-page price times EDGAR shares)" in 3 market-cap cut reasons. (5) Cut reasons use long run-on sentences with raw form names ("first 424B4 filed"). | `/pick/ADMA/` (all picks), `/step/1/LLY/`, `/step/1/CRDO/`, `/step/1/MDLN/`, `/step/1/ALAB/` | prompt (reason text comes from run output; `ADV` string also from the run file)

## UNCOVERED

Read: every fail above plus the pass rows LLY (E1-E5, E25), NBIX (E25, E29), HOOD (E20, E27), ADMA (E9, E20) and Step 2 (E10, E20).

1. **Step 2 cuts nothing and checks almost nothing.** For all 12 survivors, 3 of 5 rules (`2-SENT-MENTIONS`, `2-AH-RETAIL`, `2-AH-DOWNGRADES`) are `data_missing`. The other 2 pass with "no evidence of failure found" and one shared query that lists 14 tickers. The funnel then shows Step 2, 3 and 4 with "no cuts". A visitor sees a narrative screen that did not run. No check catches a step that is all data missing. (data, prompt)
2. **Wrong query logged for HOOD.** HOOD `2-AH-DOWNGRADES` logs the meme query "Robinhood HOOD stock meme Reddit ...", not a downgrade query. HOOD `2-SENT-MENTIONS` records 65 mentions in 24 hours, and its pick page lists "65 r/wallstreetbets mentions in one day" as a risk, yet `1b-HYPE-MEME` passes with "no evidence of failure found". (data)
3. **ADMA passes the hype and options judgement rules while its own risks cite a short-seller report, a downgrade and a securities-fraud investigation.** The `no evidence of failure found` pass sits next to cited evidence on the same stock's page. E20 only checks that a pass has a query. (data, prompt)
4. **Margin charts have empty series.** Operating margin is `data_missing` in all 5 years for LLY, ZTS and HOOD. Gross margin is missing in all 5 years for SEZL, PTCT and HOOD, and in 4 of 5 for AXSM. LLY and ZTS report operating income; the run did not derive it. E9 passes because the chart exists. (data)
5. **Average daily volume is `data_missing` on all 12 pick pages** although Step 1 recorded it for each (LLY 3845.0M USD). The page explains the gap with the tool-name text in WR2. (code, data)
6. **Hype age uses first filing, not first trade date.** `1b-HYPE-IPO` measures days since the first offering document, and falls back to SC 13G, 10-K, 10-Q/A or Form D (LLY 1994, TER 1994, INOD 1996, SEZL "D filed 2016"). Outcomes are right for the 35 stocks, but the method differs from spec §5 ("first trade date or de-SPAC close"). (spec, data)
7. **Board truncates company names.** The split-flap board shows "UNITED" for United Therapeutics, "PTC" for PTC Therapeutics and "NEUROCRINE" for Neurocrine Biosciences. The accessible label has the full names. (UI)
8. **52-week range and beta cite one page (google.com).** Spec §3 lists price, market cap, 52-week range and beta under the two-page rule; E27 reads "price" only. (spec)
9. **Derived quarters are labelled EDGAR.** Q4 and some quarterly figures are year-to-date differences (e.g. UTHR capex 389.5M − 208.8M), shown with `source: EDGAR`. The arithmetic checks out; the label hides that the figure is calculated. (data)
10. **Playwright is a devDependency (1.63.0), not in spec §6.** CLAUDE.md says the build never imports a stack choice the spec does not list. It is test tooling only. (spec)
11. **Stale paths.** `generated_by` in the run file and `docs/feature-list.json` still name `app/stock-picker/`; that folder no longer exists. Not rendered on the site. (code)
12. **Multi-fail stocks show one cut only.** MDLN fails 3 rules, TER 4, KTOS 3. The page shows the first rule in order. A visitor cannot see that MDLN also fails the IPO rule. This is the cause of the E11 fail. (spec)

EVAL DONE 29/39
