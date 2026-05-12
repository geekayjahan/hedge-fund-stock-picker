# Recommended Free-Tier Data API Stack — Hedge Fund Stock Picker

## Context

The app currently relies on **yfinance** (unofficial, rate-limited, US-biased) and **SEC EDGAR** (US-only, metadata-only in the current wrapper) for all four pipeline steps. The goal is a **full sweep of global equities (US + international)** with the **latest and most accurate** data, restricted to **free-tier APIs only**. This document lists the recommended sources, what each is for, and links to their docs/signup. Code refactor work is out of scope for this document — it is a sourcing decision.

Key facts driving the picks:
- yfinance is increasingly blocked/throttled in 2025–2026 and should be demoted to last-resort fallback.
- IEX Cloud was retired Aug 31, 2024 — remove any references.
- True global fundamentals at scale are NOT achievable on free tiers; the strategy is to **tier the universe**: full pipeline for US, prices + news + screening only for international.

## Recommended Stack

### Step 1 — Discovery & Screening

| API | Purpose | Free-tier limits | Coverage | Docs |
|---|---|---|---|---|
| **Financial Modeling Prep** | Stock screener (mkt cap, sector, P/E, beta, country); pre-computed ratios | 250 calls/day, EOD only | US (free tier) | https://site.financialmodelingprep.com/developer/docs |
| **Finnhub** | Global symbol catalog across 60+ exchanges (`/stock/symbol`), basic metrics | 60 calls/min, no daily cap | Global | https://finnhub.io/docs/api |
| **Twelve Data** | International EOD prices, volume, beta where Stooq is thin (India, Brazil, HK) | 800 calls/day, 8/min | Global, 50+ exchanges | https://twelvedata.com/docs |
| **OpenFIGI** | Identifier mapping (Yahoo ↔ ISIN ↔ FIGI ↔ FMP symbol) for cross-source stitching | ~250 req/min with free key | Global | https://www.openfigi.com/api/documentation |

### Step 2 — Narrative & Momentum

| API | Purpose | Free-tier limits | Coverage | Docs |
|---|---|---|---|---|
| **SEC EDGAR** | Form 4 insider trades (full buy/sell/shares/$value), 13F holdings + Δ, 8-Ks, full-text filing search | 10 req/sec/IP, descriptive User-Agent required, unlimited daily | US | https://www.sec.gov/search-filings/edgar-application-programming-interfaces |
| **Finnhub** | International insider transactions, insider sentiment, analyst recommendations, earnings surprises, ticker news | 60 calls/min | Global (best coverage US/UK/CA/AU/IN/EU) | https://finnhub.io/docs/api |
| **GDELT 2.0 DOC API** | Global news volume + tone timelines (65 languages), event-keyword search | No key, ~free; 15-min refresh | Global | https://blog.gdeltproject.org/gdelt-doc-2-0-api-debuts/ |
| **Marketaux** | Ticker-tagged "latest headline" fallback when GDELT keyword search is noisy | 100 req/day, 3 articles/response | 5,000+ sources, 30+ languages | https://www.marketaux.com/documentation |

### Step 3 — Due Diligence

| API | Purpose | Free-tier limits | Coverage | Docs |
|---|---|---|---|---|
| **SEC EDGAR XBRL `companyfacts` + Full-Text Search** | Multi-year standardized income statement / balance sheet / cash flow; 10-K Risk Factors & MD&A text | 10 req/sec/IP | US | https://www.sec.gov/search-filings/edgar-application-programming-interfaces |
| **Financial Modeling Prep** | 5-year income statement, balance sheet, cash flow (annual + quarterly); ratios; analyst estimates | 250 calls/day | US (free tier) | https://site.financialmodelingprep.com/developer/docs |
| **Alpha Vantage** | Cross-check + global fundamentals fallback for non-US tickers (LSE/TSE/Frankfurt via symbol suffix) | 25 calls/day, 5/min | 200k+ tickers, 20+ exchanges | https://www.alphavantage.co/documentation/ |

### Step 4 — Institutional Dashboard

| API | Purpose | Free-tier limits | Coverage | Docs |
|---|---|---|---|---|
| **Stooq** | Bulk 5y+ global price history (CSV download, no key) — fills yfinance's price role reliably | No documented cap; ~1 req/sec polite | Global (strong EU+US, lighter Asia) | https://stooq.com/db/h/ |
| **Financial Modeling Prep** | 5-yr quarterly financials trended for charts; scenario inputs (analyst targets) | 250 calls/day | US | https://site.financialmodelingprep.com/developer/docs |
| **Twelve Data** | International price history where Stooq is patchy | 800 calls/day | Global | https://twelvedata.com/docs |
| **FRED (St. Louis Fed)** | Macro context for scenarios (DGS10, CPIAUCSL, FEDFUNDS, UNRATE, VIXCLS) | Free key, 120 req/min | US macro + intl series | https://fred.stlouisfed.org/docs/api/fred/ |

## Sources to drop / demote

- **yfinance** — keep only as last-resort fallback; replace price role with Stooq + Twelve Data and fundamentals role with FMP + EDGAR.
- **IEX Cloud** — retired August 31, 2024.
- **Polygon.io free** — 5 req/min, ~2y history, no real fundamentals depth.
- **Tiingo free** — no fundamentals/news on free; thin EOD only.
- **Marketstack free** — 100 req/month is too low.
- **NewsAPI free** — 100/day with 24-hour article delay, no commercial use.
- **Nasdaq Data Link / Quandl free** — most useful datasets are now paid.

## Gaps no free API fills well

1. **Live international fundamentals at scale** — Finnhub/FMP/Alpha Vantage gate full non-US statements to paid. LSE RNS, HKEX hkexnews, JPX EDINET require per-jurisdiction scraping.
2. **Non-US insider transactions with full detail** — SEDAR+ (CA), FCA PDMR (UK), EDINET (JP) need per-jurisdiction scraping; Finnhub coverage is uneven outside US.
3. **13F-equivalent holdings outside the US** — no free aggregator unifies AMF / BaFin / UK share-register disclosures.
4. **Earnings-call transcripts** — paid everywhere.
5. **Real-time international quotes** — all free tiers are EOD or 15–30 min delayed.
6. **Forward P/E / PEG for non-US** — requires consensus estimates which Finnhub/FMP gate to paid for non-US.

**Implication:** Implement a **tiered universe** — full 4-step pipeline for US tickers; prices + news + screening only for international. Cache aggressively on a nightly schedule rather than per user session, especially for FMP (250/day) and Alpha Vantage (25/day).

## Verification

This document is a sourcing recommendation; verification means confirming each free tier still exists and is usable before any integration:

1. Sign up for free keys: Finnhub, FMP, Alpha Vantage, Twelve Data, FRED, Marketaux, OpenFIGI.
2. For each API, run a single representative request and confirm 200 + payload shape matches the docs:
   - SEC EDGAR: `GET https://data.sec.gov/submissions/CIK0000320193.json` with a real `User-Agent`
   - FMP: `GET https://financialmodelingprep.com/api/v3/income-statement/AAPL?limit=5&apikey=...`
   - Finnhub: `GET https://finnhub.io/api/v1/stock/insider-transactions?symbol=AAPL&token=...`
   - Alpha Vantage: `GET https://www.alphavantage.co/query?function=OVERVIEW&symbol=AAPL&apikey=...`
   - Twelve Data: `GET https://api.twelvedata.com/time_series?symbol=BMW.XETR&interval=1day&apikey=...`
   - Stooq: `GET https://stooq.com/q/d/l/?s=aapl.us&i=d`
   - GDELT: `GET https://api.gdeltproject.org/api/v2/doc/doc?query=apple%20earnings&format=json`
   - OpenFIGI: `POST https://api.openfigi.com/v3/mapping` with `[{"idType":"TICKER","idValue":"AAPL"}]`
3. Record daily quota burn for a typical Step 1 sweep (target ≤ 200 FMP calls/day, ≤ 20 Alpha Vantage calls/day) before wiring this into `app/data_fetcher.py`.

## Critical files (for future integration work)

- `app/data_fetcher.py` — current API surface; would house provider adapters
- `streamlit_app.py` — inlined duplicate of the data layer that must stay in sync
- `requirements.txt` — add `requests`, `edgartools` (Form 4 parsing), optionally `finnhub-python`
- `.streamlit/secrets.toml` (gitignored) — store free-tier API keys
