---
description: Run the stock-picking method (steps 1.a to 4) on one date and write runs/YYYY-MM-DD.json
argument-hint: "[YYYY-MM-DD run date, default today]"
---

# /run-picks

Run the method in `hedge-fund-stock-picker-logic.md` once, as `rules.json` encodes it, and write one run file. GK starts this by hand, reviews the file and commits it; a push deploys the site. Run from the app root (the folder holding `package.json`, `rules.json`, `scripts/`, `runs/`).

**Run date** = `$ARGUMENTS` if given (YYYY-MM-DD), else today. Every fact must be as of the run date: filings filed before it, prices from the last trading day on or before it.

## Ground rules (they bind every subagent)

1. **Rules come only from `rules.json`.** Never invent, relax, reword or skip a rule; never change a threshold. Record `rules_sha256` = SHA-256 of `rules.json` bytes (`node -e "console.log(require('crypto').createHash('sha256').update(require('fs').readFileSync('rules.json')).digest('hex'))"`) at the start; the validator rejects a run where it changed.
2. **Rule states.** Each rule a stock is tested on gets exactly one state: `pass`, `fail`, `not_checked` or `data_missing`.
   - `not_checked`: the rule's `data_needed` is `none`, or the rule does not apply by its own text (PEG for Biotech/Pharma: `thresholds_by_category` says `not_checked`).
   - `data_missing`: a request errored, or the needed field or source is absent (helper returned `state: "data_missing"`, a ratio is undefined, two prices disagree).
   - `not_checked` and `data_missing` never pass and never cut: the stock moves on and the rule shows its state.
3. **Threshold rules** compare a cited figure to the number in the rule text. Multi-year windows (`window_years`) are checked on each fiscal year in the window (`per_year`); a `trend_word` means the latest fiscal year is no worse than the first year of the window.
4. **Judgement rules** (`kind: judgement`) fail only when a cited source shows failure. Otherwise they pass with reason exactly `"no evidence of failure found"` and the web search `query` logged.
5. **OR rules** (`or_branches`) have one id: pass if any branch passes, fail only if every branch fails, `data_missing` otherwise. Log every branch result in `branches`; a cut on an OR rule lists `failed_branches` with every branch `fail`.
6. **Folds** (`folds`) are part of the rule: "Allow…" folds are exceptions that make a failing stock pass; instruction folds say how to verify.
7. **A cut** = one failing rule: `rule_id`, one-sentence `reason`, one cited `source`. The stock leaves at that step. If it fails more than one rule, the cut cites a failed exclusion rule first (a rule whose `block` starts with `EXCLUDE`: in Step 1 these are `1b-HYPE-IPO`, `1b-HYPE-AIPIVOT` and `1b-HYPE-MEME`), in `rules.json` order; only when no exclusion rule failed does it cite the first failure in `rules.json` order. Still record every state you evaluated, so the stock's page lists every rule it failed. The validator rejects a cut that cites another rule while an exclusion rule failed.
8. **Citations** on every figure and claim: `source_url` (or `source_urls`), `as_of`, `as_of_kind`. `as_of` = period end for EDGAR facts (`period_end`), quote date for prices (`quote_date`), publication date for web claims (`published`); a page with no publication date uses the retrieval date with `as_of_kind: "retrieved"`.
9. **Statement figures come only from SEC filings**, via the helpers, using the latest 10-K or 10-Q filed before the run date. Every statement figure links to sec.gov. No Yahoo Finance, no yfinance, no Finnhub figure.
10. **Prices** (and market cap, 52-week range, beta, 3-month average volume): the official close on the last trading day on or before the run date, from **two independent public quote pages on different domains**, found by web search. Record both URLs and both values in `values_seen`, then call `twoSourcePrice` (below). If they differ by more than 0.5%, the price is `data_missing` (value `null`), and every ratio using it is `data_missing`.
11. **SEC access**: only through `scripts/edgar.mjs` (it sends `SEC_USER_AGENT` from `.env` on every request and stays under 10 requests a second). Never print, log or write the User-Agent value. Do not hit sec.gov with any other tool. Behind an HTTPS proxy, prefix node with `NODE_USE_ENV_PROXY=1`.
12. **Wording of visitor-facing text.** Every `reason` (cuts, rule states, figures), category `notes`, score `sentence`, thesis, risk and catalyst is read by a visitor, not by a developer. Write each reason as one complete sentence in plain words, with a subject and a verb. Never name a script, file or field (`validate-run.mjs`, `thresholds_by_category`, `not_checked`, `data_missing`, "the EDGAR helpers"), and never use terms invented for this run ("allow fold", "two-page price"); say what they mean ("the rule's exception", "the checked price"). Explain a form name the first time it appears ("the first IPO prospectus (424B4)"), or use the plain name alone. Rewrite a helper's short reason ("price or shares missing") as a sentence that says what is missing and what it stops ("The price or the share count is missing, so the market cap cannot be calculated."). No em dashes; no sentence that starts with "That" or "And"; no sentence of two or three words; no "not X, but Y". Two exact phrases stay as the spec gives them: "no evidence of failure found" and "AI share not disclosed".
13. **Stale-run label** ("Data as of DATE, N days old") is a site concern computed at build time; it is not applicable at run time. Do not write it into the run file.

## Helpers (Node, from the app root)

| need | command or import |
|---|---|
| ticker → CIK, exchange, US listing | `node scripts/edgar.mjs lookup TICKER` |
| submissions: first filing, first 10-K, first 424B4, SPAC signals, SIC, latest 10-K/10-Q before run date | `node scripts/edgar.mjs profile TICKER --before RUN_DATE` |
| five FY revenue and gross/operating/net margin with filing dates; quarterly TTM inputs; balance sheet; FY balance sheets | `node scripts/edgar.mjs financials TICKER --before RUN_DATE` |
| one raw companyfacts concept | `node scripts/edgar.mjs fact TICKER us-gaap:Concept --before RUN_DATE` |
| insider Form 4 list and parsed transactions | `node scripts/edgar.mjs form4 TICKER --since YYYY-MM-DD --parse N` |
| SC 13D/13G about the issuer | `node scripts/edgar.mjs ownership TICKER --since YYYY-MM-DD` (13F holdings are filed per manager: `thirteenFList(managerCik)`; per-issuer 13F positions are otherwise `data_missing`) |
| derived ratios per §3 (P/E, PEG, P/B, ROIC, net debt/EBITDA, Rule of 40, ADV, market cap) | `node scripts/ratios.mjs TICKER --before RUN_DATE --price P1,P2 --price-urls URL1,URL2 --price-date QUOTE_DATE [--adv-shares N] [--full]`, or import `ratiosFor(financials, twoSourcePrice(...), advShares)` from `scripts/ratios.mjs` |
| validate the run file | `node scripts/validate-run.mjs .run-work/RUN_DATE/run.json` (exit 0 valid, 2 valid stop, 1 problems) |

Formulas (spec §3, implemented in `ratios.mjs`; do not recompute by hand): TTM = sum of the last four quarters; P/E = price ÷ TTM diluted EPS; PEG = P/E ÷ (3-year EPS CAGR × 100); Rule of 40 = revenue growth % + FCF margin %; net debt/EBITDA uses TTM EBITDA; ADV = 3-month average shares traded × price. Derived figures keep both the EDGAR and the price links.

## Procedure

Work files go in `.run-work/RUN_DATE/` (gitignored). Use **one subagent per step** (Task tool), in the foreground, in order; for Steps 1.b, 2 and 3, fan out one subagent per batch of about 6 stocks and merge. Each subagent gets: the run date, `rules.json` (only the rules for its step), these ground rules, the helper table, and its input file; it returns JSON in the run-file shape for its step. The main session merges, checks counts, and never edits a subagent's rule verdicts without re-running that stock.

### Step 1.a: Universe (subagent "discovery")
- Follow prompt 1.a's discovery criteria and themes with web search to find **30 to 35** candidates across market caps.
- Keep only companies listed on a US exchange that file 10-Ks with the SEC: run `edgar.mjs lookup` and `profile`; require `us_exchange: true` and `has_10k: true`. Replace any that fail before the Universe is fixed (that is selection, not a cut).
- Record each as `{ ticker, name, cik, exchange, sic, has_10k, found_by: { query, source_url, as_of, as_of_kind } }`.
- 1.a cuts nothing.

### Step 1.b: Category and screening (subagents "screen", batched)
- **Category** by the first test met, in this order, and log `test_met` exactly:
  1. `Biotech/Pharma` if SIC is 2834, 2836 or 8731 → `test_met: "SIC 2834/2836/8731"` (evidence: submissions URL).
  2. `AI-enhanced` if a 10-K segment or revenue line labelled AI is over 20% of revenue → `"AI revenue >20%"`. If none is disclosed the test is not met: add `notes: "AI share not disclosed"`.
  3. `Growth` if the 3-year revenue CAGR (latest FY vs three FYs earlier, from `financials`) is over 25% → `"3-year revenue CAGR >25%"`.
  4. else `Value` → `"none met"`.
- Test every stock against its category's rules plus the `shared` step-1 rules (Proven Track Record, Valuation Framework, Liquidity, Exclude Recent Hype). Never apply another category's rules. PEG uses `thresholds_by_category` (2.0 Growth and AI-enhanced, 1.0 Value, `not_checked` Biotech/Pharma).
- **Exclude Recent Hype (1b-HYPE-IPO)**: cut when the first trade date (first 424B4, or first filing if no IPO prospectus) or the de-SPAC close (8-K12B / S-4 / 425 / DEFM14A, or `blank_check_history`) is under 12 months before the run date; cite that EDGAR filing.
- Output `steps[0]` with `categories`, `rule_states`, `cuts`, `survivors`, `count_in` (= Universe size), `count_out`.

### Step 2: Narrative exclusions (subagents "narrative", batched)
- Apply only the step-2 rules (`2-SENT-*`, `2-AH-*`) to Step 1 survivors, with web search; log each query.
- Build the prompt-2 narrative notes for the log (`inputs`), but only rules cut.
- **If fewer than 10 survive Step 2: stop.** Write the stopped record (below) and do not continue. Never relax a rule to get to 10.

### Step 3: Exclusions, scoring and rank (subagents "diligence", batched)
1. Apply the step-3 exclusion rules (`3-STP-*`) first; prompt 3's ALLOW list is folded into `3-STP-COSTCUT` as an exception.
2. **If fewer than 10 remain after these exclusions: stop** (stopped record, below).
3. Score each remaining stock **1 to 10** (integers) on the nine criteria, in this order: Narrative Authenticity, Management Credibility, Financial Quality, SEC Filing Consistency, Risk Transparency, Business Model Durability, Management Excellence, Competitive Position, Growth Sustainability. Each score has one sentence and, where it rests on a fact, that fact's citation.
4. `mean` = average of the nine. Rank by mean descending, ties by Financial Quality descending, then ticker A to Z. The top 15 (or all, if fewer) are picks; each stock ranked below 15th is cut with `rule_id: "3-RANK"`, a one-sentence reason and `mean_score`.
5. Record `scores` (`{ criteria, mean, rank }` per stock) and `tie_break`.

### Step 4: Pick-page content (subagents "dossier", one per 3 picks)
Step 4 cuts nothing (`count_out = count_in`). For each pick build exactly what the pick page shows, all cited:
- `thesis`: 2 to 3 sentences, with `sources`.
- `scores`: the Step 3 entry, unchanged.
- `price` via the two-source rule; `market_cap`, `range_52w`, `beta` from the quote pages.
- `ratios` from `ratiosFor` (pe, pb, peg, roic, net_debt_ebitda, rule_of_40, adv).
- `financials`: the last five 10-K fiscal years from `edgar.mjs financials` (revenue, gross/operating/net margin, `filed`, `filing_url` on sec.gov).
- `risks` (cited) and `catalysts`, each in one `window`: `0-12m`, `1-3y` or `3y+`, cited.
Prompt 4's DCF scenarios, peer comparisons, quarterly series and stress tests are out of scope; do not produce them.

## Write

1. Assemble `.run-work/RUN_DATE/run.json` in the `run_file_schema` of `app-spec.json`: `run_date`, `status: "complete"`, `generated_by` (command + model id), `sec_user_agent_used: true`, `rules_sha256`, `price_rule`, `universe`, `steps` (1 to 4, each with `inputs`, `count_in`, `count_out`, `survivors`, `cuts`, `rule_states`), `picks`.
2. Run `node scripts/validate-run.mjs .run-work/RUN_DATE/run.json`. Fix every reported problem by re-running the affected stock's step, never by editing a verdict or a threshold. Repeat until it passes (exit 0).
3. Copy it to `runs/RUN_DATE.json`. Do not commit; tell GK the file is ready for review, with the funnel counts and the pick list.

**Stopped record** (too few survivors): write `.run-work/RUN_DATE/stopped.json` with `status: "stopped"`, `stop: { step, reason: "too few survivors", survivors: N }`, the steps up to and including the stopping step, `picks: []` and the same `rules_sha256`. Validate it (exit 2 means a valid stop). **Never write a stopped run to `runs/`.** Report "too few survivors" to GK with the counts.
