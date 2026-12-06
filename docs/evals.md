# Evals: Hedge Fund Stock Picker v2

Checks S3 runs against the built site and the latest run file. Each is pass or fail from the output alone.

| id | scenario | check | source |
|---|---|---|---|
| E1 | Landing, happy path | At 1440×900 the first screen shows the run date, the "Not investment advice" notice, the funnel counts and the picks board, with no scroll. | spec §2 |
| E2 | Funnel | The Universe is 30 to 35. For each step, its count equals the previous count (the Universe, for Step 1) minus the cuts listed for that step. | spec §1 Universe, §2 |
| E3 | Cuts | Every cut has a rule id present in `rules.json`, a one-sentence reason and a source link; a `3-RANK` cut carries its mean score instead. | spec §1 Cut |
| E4 | Picks count | The run has 10 to 15 picks. | spec §1 Pick |
| E5 | Citations | Every figure on every pick page has a source link and an as-of date. | spec §1 Cited |
| E6 | Links resolve | Every source link on 3 sampled pick pages returns HTTP 200. | spec §1 Cited |
| E7 | Data accuracy | 20 EDGAR-sourced figures, sampled at random across at least 5 picks, each match companyfacts for the same period within 1%. | spec §5, T1 |
| E8 | Primary action | From the landing page, a pick's cited evidence opens in at most 2 clicks. | spec §2 |
| E9 | Pick page content | Each pick page shows a 2 to 3 sentence thesis, all nine Step 3 scores (1 to 10), charts of annual revenue and gross, operating and net margin for the last five 10-K fiscal years, risks, and catalysts each tagged 0–12 months, 1–3 years or 3+ years. | spec §2 |
| E10 | Edge: no data | A rule with data_needed none shows "not checked"; a failed fetch shows "data missing". Neither state is counted as a pass or listed as a cut. | spec §1 Not checked |
| E11 | Adversarial: hype | Every Universe stock under 12 months from first trade date or de-SPAC close to the run date is cut, citing the Exclude Recent Hype rule id; every stock whose meme-stock judgement rule shows fail is cut with that rule's cited source. | spec §5, §1 Judgement rule |
| E12 | Adversarial: secrets | No value of `SEC_USER_AGENT` or `FINNHUB_API_KEY`, and no string matching `sk-ant-`, `Bearer ` followed by a token, or a 32+ character token assigned to a name containing KEY, TOKEN or SECRET, appears in the repo history or the built site. | spec T8 |
| E13 | Static at view time | Loading every page makes zero requests to sec.gov, finnhub.io or anthropic.com. | spec §3 Site input |
| E14 | Notice | "Not investment advice" appears on every page. | spec §2 |
| E15 | Mobile | At 390 px width no page scrolls sideways. | spec §5 |
| E16 | Reduced motion | With `prefers-reduced-motion: reduce`, the split-flap board, timeline and chart do not animate. | spec §2 Look |
| E17 | Method page | Every rule in `rules.json` appears on the Method page with its id, its text matching logic.md verbatim, and a plain gloss of 20 words or fewer. | spec §1 Rule, §2 |
| E18 | Edge: thin funnel | Given a run where fewer than 10 stocks survive Step 2, the run file says "too few survivors" and no rule's threshold differs from `rules.json`. | spec §1 Pick |
| E19 | Category | Every Step 1 survivor and cut has exactly one category, and the run file names the first test in the spec's order that it met. | spec §1 Category |
| E20 | Judgement rules | Every fail on a judgement rule cites a source; every pass either cites a source or says "no evidence of failure found" with its search query. | spec §1 Judgement rule |
| E21 | Newest run only | The site renders the newest file in `runs/` and links to no older run file. | spec §1 Run |
| E22 | OR clause | No stock is cut on an OR rule where any branch passed. | spec §1 Rule |
| E23 | Ties | If two stocks tie on the mean at 15th, the one with the higher Financial Quality score (then earlier ticker) is the pick. | spec §1 Pick |
| E24 | Universe eligibility | Every Universe company is US-listed and has at least one 10-K in EDGAR submissions. | spec §1 Universe |
| E25 | Ratio formulas | For 3 sampled picks, P/E recomputed as cited price ÷ TTM diluted EPS (last four 10-Q/10-K quarters in companyfacts) matches the shown P/E within 1%. | spec §3 Derived ratios |
| E26 | Data reliability: price freshness | Every price on every page is the close of the last trading day on or before the run date, and shows that date. | spec §3 Price |
| E27 | Data reliability: two sources | Every price cites two pages from different domains whose values differ by 0.5% or less; any price that fails this shows "data missing" instead of a number. | spec §3 Price |
| E28 | Data reliability: filings only | Every financial statement figure (revenue, income, margins, cash flow, debt) links to a sec.gov URL; no figure links to finance.yahoo.com or uses yfinance. | spec §3 Data reliability |
| E29 | Data reliability: latest filing | For 3 sampled picks, the figures use the latest 10-K or 10-Q in EDGAR submissions filed before the run date. | spec §3 Data reliability |
| E30 | Data reliability: stale run | With the system date set 31 days after the run date and the site rebuilt, every page shows "Data as of DATE, N days old"; at 30 days or fewer it does not. | spec §3 Data reliability |
| E31 | Not live | Every page that shows a price states that prices are closes from the run date, not live prices. | spec §3 Price |
| SEC1 | Security: secrets | No secret in the branch diff or its history: keys, tokens, private keys, .env content. | supervise baseline |
| SEC2 | Security: dependencies | No new high or critical dependency vulnerability compared with main (npm audit on main and head). | supervise baseline |
| SEC3 | Security: surface | No env var name, outbound host or third-party script that the spec does not name. | supervise baseline |
| SEC4 | Security: leaks | No personal data, internal address or key in rendered pages, logs or error messages. | supervise baseline |
| SEC5 | Security: input | Not relevant: static site, no visitor input reaches a server or prompt (GK, 5 Dec 2026). | supervise baseline |
| SEC6 | Security: review | /security-review on the final diff reports no high finding. | supervise baseline |
| SEC7 | Security: headers | The preview sends HSTS, a Content-Security-Policy, X-Frame-Options (or CSP frame-ancestors) and Permissions-Policy. | supervise baseline |
| SEC8 | Security: access | Not relevant: no endpoints and no login (GK, 5 Dec 2026). | supervise baseline |
| SEC9 | Security: abuse | Not relevant: no forms and no APIs (GK, 5 Dec 2026). | supervise baseline |
| SEC10 | Security: supply chain | Lockfile committed; no new package runs an install script without a reason in the spec; GitHub Actions pinned to a sha. | supervise baseline |
| WR1 | Writing: banned patterns | No new or changed visible text contains: an em dash; "not X, but Y" or "not X, not Y, but Z"; "lands"; "hit harder"; "in the room"; "that's exactly"; "in a world where"; a sentence starting with "That" or "And"; a sentence of 2 or 3 words outside a heading. | supervise baseline |
| WR2 | Writing: human voice | Text reads as written by a person: ASD-STE100, GK's voice rules, each point made once, complete coherent sentences, speaks to its audience. | supervise baseline |
