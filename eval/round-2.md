# Round 2 judge report

Commit graded: 504a1d0. docs/evals.md blob f1722649174ac5a0f7377a3efbb7f45aa88d2621 (confirmed). Site built with `npm ci && npm run build` and served from `out/` (74 pages). Network: sec.gov reachable with the required User-Agent; every other host was refused by the proxy (403). I wrote my own scripts and did not rely on checks/quick.mjs.

Result: 32 pass, 3 fail, 4 can't-tell, out of 39 graded. SEC5, SEC8 and SEC9 are n/a. SEC6 is graded by the supervisor.

## Scorecard

| ID | verdict | evidence |
|---|---|---|
| E1 | pass | 1440x900 screenshot: run date 2026-12-05, "Not investment advice" banner, counts 35/11/11/11/11 and the 11-row board all in view; scrollHeight 900 = viewport 900. |
| E2 | pass | Universe 35. Step 1 35-24=11, Step 2 11-0, Step 3 11-0, Step 4 11-0. Survivor lists equal previous set minus cuts at every step. Landing and Method pages show the same counts. |
| E3 | pass | 24 cuts, all in Step 1. Every rule_id exists in rules.json, every reason is one sentence, every cut has source or source_urls. No 3-RANK cut occurred. |
| E4 | pass | 11 picks. |
| E5 | fail | See fail list: the average-daily-volume figure on every pick page. All 281 other figures with a value have a link and an as-of date. |
| E6 | can't-tell | 3 sampled pages (LLY, HOOD, ADMA), 46 unique links. All 30 sec.gov links returned 200. The 16 other hosts (google.com, statmuse.com, trialfriend.com, ozmosi.com, and others) were refused by the proxy, so no status was read. |
| E7 | pass | 761 EDGAR nodes across 11 picks. 607 match companyfacts on concept and period, 0 differ by more than 1%. The other 154 are derived quarters (Q4 = FY minus 9M) or gross-profit subtractions that companyfacts does not list. Revenue series for all 11 picks: no concept switch, no jump (INCY and ALNY show Revenues = RevenueFromContract... for FY2021-22). |
| E8 | pass | Landing row link `/pick/LLY/` (click 1), first evidence link on the pick page opens the source (click 2). |
| E9 | pass | All 11 pages: thesis of 2 sentences, nine scores as N/10, revenue chart and margin chart, risks, catalysts tagged "0 to 12 months", "1 to 3 years" or "3 years or more". Gaps shown as DATA MISSING are listed in UNCOVERED. |
| E10 | pass | PEG shows "not checked" for Biotech/Pharma. Missing inputs show "data missing". Step page TER: "5 failed, 3 with data missing, 6 passed", neither state counted as pass or cut. No rule in rules.json has data_needed none, so that exact case never occurs. |
| E11 | pass | Only MDLN is under 12 months (first prospectus 2025-12-18). It is cut with 1b-HYPE-IPO. EDGAR submissions show the other 34 first filings are 2016 or older. No stock has a meme rule in state fail. |
| E12 | pass | Scan of all history and `out/` for sk-ant-, Bearer tokens, private keys and 32+ character KEY/TOKEN/SECRET assignments found only regex text in checks and docs. `.env` ignored, `.env.example` empty. |
| E13 | pass | 74 pages loaded headless: 0 requests to any non-local host. |
| E14 | pass | Banner present on all 74 pages. |
| E15 | pass | At 390 px no page has scrollWidth above clientWidth (74 pages). |
| E16 | pass | With reduce: board text unchanged over 1.8 s, 0 running animations on `/` and `/method/` (timeline). Without reduce the board changes and the timeline animates. Chart uses `isAnimationActive={!reduce}`. |
| E17 | pass | 56 of 56 rules on /method/ with id, text equal to rules.json and found in logic.md, gloss present, longest gloss 20 words or fewer. |
| E18 | can't-tell | The run has 11 survivors, so the case never occurs. test/fixtures/thin-funnel.json (synthetic) is stopped after Step 2 with 8 survivors and the same rules_sha256, but it is not a build output. |
| E19 | pass | 35 of 35 stocks have one category and a test_met line. SIC checked against EDGAR submissions for all 35. AI test logged "AI share not disclosed" where not met. |
| E20 | pass | 258 judgement states: 2 fail, both with a source. 256 pass, each with a source or "no evidence of failure found" plus a query. |
| E21 | pass | Only runs/2026-12-05.json exists. lib/data.ts reads the sorted newest file. No page links to runs/. The older-file case is untested. |
| E22 | pass | 170 OR-rule states. Every state matches its branches. No cut sits on an OR rule with a passing branch (KTOS ROIC: both branches fail). |
| E23 | can't-tell | No tie at 15th place (11 picks). Tie at 7th (HOOD and PTCT, mean 6.778) breaks correctly to HOOD, FQ 7 over 6. |
| E24 | pass | All 35 are on NYSE or Nasdaq per EDGAR `exchanges`, each has at least one 10-K in submissions. |
| E25 | pass | Recomputed price / sum of last four quarterly diluted EPS: LLY 46.22, NBIX 25.91, UTHR 21.34 equal the shown values. ZTS, INCY, ADMA, HOOD also match. |
| E26 | pass | All 11 prices dated 2026-12-04, a Friday; 2026-12-05 is a Saturday. Each shows "close of 2026-12-04". |
| E27 | fail | See fail list. |
| E28 | pass | Every revenue and margin figure links to sec.gov only. No yahoo or yfinance text in `out/` or code. |
| E29 | pass | For all 11 picks the latest 10-Q before 2026-12-05 (period 2026-09-30, filed 2026-10-28 to 2026-11-05) is the filing used. |
| E30 | pass | Build with clock at 2027-01-05 (31 days): all 74 pages show "Data as of 2026-12-05, 31 days old". Normal build (1 day): none do. Site rebuilt normally afterwards. |
| E31 | pass | "Prices are closes from the run date, not live prices" is in the banner on all 74 pages. |
| SEC1 | pass | No secret in history. The only email-like strings are an old example address on main and commit metadata. |
| SEC2 | pass | `npm audit`: 0 vulnerabilities. origin/main is the old Streamlit app and has no package.json, so nothing new at high or critical. |
| SEC3 | pass | One env var (SEC_USER_AGENT, named in spec). Only outbound host in code is data.sec.gov. No third-party scripts in `out/`. |
| SEC4 | pass | No email, path, localhost or key in rendered HTML. |
| SEC5 | n/a | Owner decision. |
| SEC6 | supervisor | Supervisor grades. |
| SEC7 | can't-tell | No live preview. vercel.json sets HSTS, CSP (with frame-ancestors none), X-Frame-Options DENY and Permissions-Policy on `/(.*)`. Config passes, live headers not seen. |
| SEC8 | n/a | Owner decision. |
| SEC9 | n/a | Owner decision. |
| SEC10 | pass | package-lock.json committed. No package has an install script. No .github directory, so no Actions to pin. |
| WR1 | pass | Scan of all visible text on 74 pages: no em or en dash, no "not X, but Y", "lands", "hit harder", "in the room", "that's exactly", "in a world where", no sentence starting "That" or "And", no 2 or 3 word sentence outside headings and names. |
| WR2 | fail | See fail list. |

## Fails

ID | expected | seen | evidence | layer
---|---|---|---|---
E5 | Every figure on every pick page has a source link and an as-of date | Average daily volume shows "DATA MISSING" but the text prints the dollar value with no link and no date, on all 11 pick pages. Values: LLY 3,845 M, NBIX 265.5 M, INCY 203.4 M, ALNY 392.2 M, AXSM 136.3 M, BMRN 170.3 M, HOOD 1,412.3 M, PTCT 69.1 M, ADMA 44.4 M, plus UTHR and ZTS. | out/pick/*/index.html, "Step 1 recorded N million USD for the liquidity rule 1b-LIQ-ADV" | code
E27 | Every price cites two pages from different domains within 0.5%, else "data missing" | (a) 52-week low and high on all 11 pick pages, 22 prices, each cite google.com only and carry data-kind="price". (b) Reference prices used in the CRDO, INOD and FSLR cuts (69.01, 45.66, 201.57 USD on 2024-12-04) have one source in the run file (statmuse.com) and no quote link on the page. The 11 closes pass (google.com and statmuse.com, deviation 0). | runs/2026-12-05.json picks[].range_52w.low.source_url; steps[0].rule_states.CRDO.1b-GRO-REVG.fold.source; out/pick/LLY/index.html data-figure="low_52w" | spec (two-page rule is unclear for 52-week and reference prices), data
WR2 | Plain, complete, human sentences; no internal names | (a) All 22 catalysts on 11 pages are noun phrases with no verb, for example "Further Symbravo and Sunosi growth.", "Banking, tokenization and agent products in the 2026+ priorities.", "FDA action date of June 24, 2027 for oral ralinepag." (b) Step pages show "Test met: none met" and "Value · test met: none met", a field name shown raw. (c) Claims use "EDGAR inputs", "EDGAR earnings", "EDGAR shares outstanding", "10-K series", "XBRL" (ADMA, HOOD, NBIX, ZTS, LLY pages). (d) Company names are broken by title-casing: "Tg Therapeutics", "Adma Biologics", "Ptc Therapeutics", "Ionq", "Sentinelone" on step pages. | runs/2026-12-05.json picks[].catalysts; app/step/[n]/page.tsx:126; lib/format.ts:23 | prompt (a, c), code (b, d)

## UNCOVERED

Problems no check catches. Fails and five passing rows read (E2, E19, E20, E25, E10).

1. Step 2 screens nothing. 3 of its 5 rules (2-SENT-MENTIONS, 2-AH-RETAIL, 2-AH-DOWNGRADES) are data_missing for all 11 stocks (33 states). Only the two options rules pass. The page and funnel still present Step 2 as a gate that cut 0. For HOOD the run holds 65 wallstreetbets mentions in 24 hours, yet the state is data_missing. Layer: prompt, data.
2. Judgement passes reuse queries. 215 judgement states carry a query, but only 25 distinct queries exist. Many "no evidence of failure found" results cite a query about a different topic (HOOD 3-STP rules use the "meme Reddit retail favorite" query). HOOD's own page calls it a "retail-trading favourite with 65 r/wallstreetbets mentions", while 1b-HYPE-MEME passes. Layer: prompt.
3. MDLN 1b-PTR-HISTORY is state fail with branches fail and data_missing. The spec says an OR rule fails only when every branch fails, so it should be data missing. MDLN's page lists it as a failed rule. The cut itself (1b-HYPE-IPO) is correct. Layer: code.
4. The AI-enhanced category is never assigned. All 21 non-bio stocks log "AI share not disclosed", including INOD, IONQ, S and DUOL, so the test never discriminates. Layer: data, prompt.
5. Chart gaps on pick pages: LLY and ZTS have no operating margin for any year (OperatingIncomeLoss not tagged), PTCT and AXSM have no gross margin for most years, HOOD has no gross or operating margin and no market cap or P/B, AXSM has no FY2021 revenue (chart shows 4 years). Eight of 11 picks lack at least one of P/E, PEG, ROIC, net debt/EBITDA or Rule of 40, and all 11 lack average daily volume. E9 passes because "data missing" is the spec state, but the pick pages are thin. Layer: data, code.
6. Narrative sources are weak for a public site: stocktwits.com, koalagains.com, scanx.trade, tickeron.com, sentiment-trading.com, ad-hoc-news.de, altindex.com cited for theses, risks and judgement results. ADMA is a pick (rank 11) with an open short-seller and fraud-inquiry story sourced from stocktwits. No check tests source quality. Layer: prompt.
7. The split-flap board cuts company names to "UNITED" (United Therapeutics) and "PTC" (PTC Therapeutics). Layer: UI.
8. The TER cut reason reads "with a 52-week low of 182.16 USD ... the price rose at most 29.3% in 12 months", an inferred bound presented as a fact. Layer: prompt.
9. E21 and E18 cannot be tested with one run file and no thin run in `runs/`. A second run and a thin-funnel run are needed in a later round.
10. Both quote pages for each of the 11 closes show identical values to the cent (deviation 0.000%). That is possible, but I could not open either page to confirm. Layer: data.
