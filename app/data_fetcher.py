"""
Data fetching layer for Hedge Fund Stock Picker.
Uses yfinance (free) for market data and SEC EDGAR API (free) for filings.
"""

import yfinance as yf
import pandas as pd
import numpy as np
import requests
import json
from datetime import datetime, timedelta
from functools import lru_cache
import time


# --- SEC EDGAR ---

SEC_HEADERS = {
    "User-Agent": "HedgeFundPicker research@example.com",
    "Accept": "application/json",
}

SECTOR_THEMES = {
    "AI Infrastructure & Applications": [
        "PLTR", "AI", "SMCI", "SNOW", "DDOG", "MDB", "PATH", "CRWD",
        "NET", "ESTC", "DKNG", "CFLT", "IOT", "BBAI", "SOUN",
    ],
    "Energy Transition": [
        "ENPH", "SEDG", "FSLR", "RUN", "BLDP", "PLUG", "BE", "CHPT",
        "QS", "STEM", "ARRY", "SHLS",
    ],
    "Healthcare Innovation": [
        "ISRG", "DXCM", "VEEV", "HIMS", "RXRX", "TDOC", "NTRA",
        "SDGR", "EXAS", "RPRX",
    ],
    "Industrial Automation": [
        "ROK", "TER", "CGNX", "NOVT", "OUST", "AEVA",
        "RKLB", "KRNT", "IRBT",
    ],
    "Cybersecurity": [
        "CRWD", "PANW", "ZS", "FTNT", "S", "CYBR", "TENB", "RPD",
        "VRNS", "QLYS",
    ],
    "Space & Defense": [
        "RKLB", "ASTS", "LUNR", "RDW", "BKSY", "MNTS", "LHX",
        "LDOS", "KTOS",
    ],
    "Financial Technology": [
        "XYZ", "AFRM", "SOFI", "UPST", "HOOD", "NU", "COIN",
        "MARA", "RIOT", "BILL",
    ],
    "Next-Gen Tech Platforms": [
        "IONQ", "RGTI", "QBTS", "ARQQ", "ACHR", "JOBY", "RKLB",
        "U", "SNAP", "META",
    ],
}


def get_universe():
    """Get the full universe of tickers across all themes."""
    all_tickers = set()
    for tickers in SECTOR_THEMES.values():
        all_tickers.update(tickers)
    return sorted(list(all_tickers))


def get_theme_for_ticker(ticker: str) -> list[str]:
    """Get the themes a ticker belongs to."""
    themes = []
    for theme, tickers in SECTOR_THEMES.items():
        if ticker in tickers:
            themes.append(theme)
    return themes if themes else ["Other"]


@lru_cache(maxsize=200)
def fetch_stock_data(ticker: str) -> dict | None:
    """Fetch comprehensive stock data from yfinance."""
    try:
        stock = yf.Ticker(ticker)
        info = stock.info
        if not info or "symbol" not in info:
            return None

        # Get historical prices for trend analysis
        hist_5y = stock.history(period="5y")
        hist_1y = stock.history(period="1y")

        data = {
            "ticker": ticker,
            "name": info.get("longName", info.get("shortName", ticker)),
            "sector": info.get("sector", "N/A"),
            "industry": info.get("industry", "N/A"),
            "themes": get_theme_for_ticker(ticker),
            "timestamp": datetime.now().strftime("%Y-%m-%d %H:%M"),

            # Market Performance
            "market_cap": info.get("marketCap", 0),
            "current_price": info.get("currentPrice", info.get("regularMarketPrice", 0)),
            "fifty_two_week_high": info.get("fiftyTwoWeekHigh", 0),
            "fifty_two_week_low": info.get("fiftyTwoWeekLow", 0),
            "beta": info.get("beta", 0),
            "avg_volume": info.get("averageVolume", 0),
            "avg_volume_10d": info.get("averageVolume10days", 0),

            # Income Statement
            "revenue": info.get("totalRevenue", 0),
            "gross_profit": info.get("grossProfits", 0),
            "operating_income": info.get("operatingIncome", info.get("ebitda", 0)),
            "ebitda": info.get("ebitda", 0),
            "net_income": info.get("netIncomeToCommon", 0),
            "eps_ttm": info.get("trailingEps", 0),

            # Growth
            "revenue_growth": info.get("revenueGrowth", 0),
            "earnings_growth": info.get("earningsGrowth", 0),

            # Profitability
            "gross_margin": info.get("grossMargins", 0),
            "operating_margin": info.get("operatingMargins", 0),
            "net_margin": info.get("profitMargins", 0),
            "ebitda_margin": (info.get("ebitda", 0) / info.get("totalRevenue", 1))
                if info.get("totalRevenue", 0) > 0 else 0,

            # Efficiency & Returns
            "roe": info.get("returnOnEquity", 0),
            "roa": info.get("returnOnAssets", 0),

            # Valuation
            "pe_ratio": info.get("trailingPE", 0),
            "forward_pe": info.get("forwardPE", 0),
            "pb_ratio": info.get("priceToBook", 0),
            "ps_ratio": info.get("priceToSalesTrailing12Months", 0),
            "ev_revenue": info.get("enterpriseToRevenue", 0),
            "ev_ebitda": info.get("enterpriseToEbitda", 0),
            "peg_ratio": info.get("pegRatio", 0),

            # Financial Strength
            "current_ratio": info.get("currentRatio", 0),
            "debt_to_equity": info.get("debtToEquity", 0),
            "total_cash": info.get("totalCash", 0),
            "total_debt": info.get("totalDebt", 0),
            "free_cash_flow": info.get("freeCashflow", 0),

            # Ownership
            "institutional_ownership": info.get("heldPercentInstitutions", 0),
            "insider_ownership": info.get("heldPercentInsiders", 0),

            # Analyst
            "target_mean_price": info.get("targetMeanPrice", 0),
            "recommendation": info.get("recommendationKey", "N/A"),
            "num_analysts": info.get("numberOfAnalystOpinions", 0),

            # Dividends
            "dividend_yield": info.get("dividendYield", 0),

            # Historical prices (for charts)
            "hist_5y": hist_5y if not hist_5y.empty else None,
            "hist_1y": hist_1y if not hist_1y.empty else None,
        }

        # Calculate derived metrics
        price = data["current_price"]
        high52 = data["fifty_two_week_high"]
        if high52 and high52 > 0:
            data["pct_from_52w_high"] = ((price - high52) / high52) * 100
        else:
            data["pct_from_52w_high"] = 0

        # Market cap category
        mc = data["market_cap"]
        if mc > 0:
            if mc < 500_000_000:
                data["cap_category"] = "Micro Cap"
            elif mc < 2_000_000_000:
                data["cap_category"] = "Small Cap"
            elif mc < 20_000_000_000:
                data["cap_category"] = "Mid Cap"
            else:
                data["cap_category"] = "Large Cap"
        else:
            data["cap_category"] = "N/A"

        return data
    except Exception as e:
        print(f"Error fetching {ticker}: {e}")
        return None


def fetch_multiple_stocks(tickers: list[str], progress_callback=None) -> list[dict]:
    """Fetch data for multiple stocks with optional progress callback."""
    results = []
    total = len(tickers)
    for i, ticker in enumerate(tickers):
        if progress_callback:
            progress_callback(i / total, f"Fetching {ticker} ({i+1}/{total})")
        data = fetch_stock_data(ticker)
        if data:
            results.append(data)
        time.sleep(0.2)  # Rate limiting
    return results


def stocks_to_dataframe(stocks: list[dict]) -> pd.DataFrame:
    """Convert stock data list to a pandas DataFrame (excluding hist columns)."""
    records = []
    for s in stocks:
        record = {k: v for k, v in s.items() if k not in ("hist_5y", "hist_1y")}
        record["themes"] = ", ".join(s.get("themes", []))
        records.append(record)
    return pd.DataFrame(records)


# --- Screening Filters ---

def screen_value(df: pd.DataFrame) -> pd.DataFrame:
    """Apply value stock screening criteria."""
    mask = (
        (df["market_cap"] >= 1e9) & (df["market_cap"] <= 50e9) &
        (df["revenue_growth"] > 0.10) &
        (df["pe_ratio"] > 0) & (df["pe_ratio"] < 25) &
        (df["pb_ratio"] > 0) & (df["pb_ratio"] < 4)
    )
    return df[mask].copy()


def screen_growth(df: pd.DataFrame) -> pd.DataFrame:
    """Apply growth stock screening criteria."""
    mask = (
        (df["market_cap"] >= 500e6) & (df["market_cap"] <= 20e9) &
        (df["revenue_growth"] > 0.20) &
        (df["gross_margin"] > 0.35)
    )
    return df[mask].copy()


def screen_biotech(df: pd.DataFrame) -> pd.DataFrame:
    """Apply biotech/pharma screening criteria."""
    mask = (
        (df["sector"].str.contains("Health", case=False, na=False) |
         df["industry"].str.contains("Bio|Pharma|Drug", case=False, na=False)) &
        (df["total_cash"] > 0)
    )
    return df[mask].copy()


def screen_ai_enhanced(df: pd.DataFrame) -> pd.DataFrame:
    """Screen for AI-enhanced sector stocks."""
    ai_tickers = set(SECTOR_THEMES.get("AI Infrastructure & Applications", []))
    mask = df["ticker"].isin(ai_tickers) & (df["revenue_growth"] > 0.15)
    return df[mask].copy()


def apply_liquidity_filters(df: pd.DataFrame) -> pd.DataFrame:
    """Apply liquidity requirements."""
    mask = (
        (df["market_cap"] >= 200e6) &
        (df["avg_volume"] >= 100_000)
    )
    return df[mask].copy()


# --- Scoring ---

def compute_scores(df: pd.DataFrame) -> pd.DataFrame:
    """
    Compute a composite investment score (1-10) based on available metrics.
    """
    scored = df.copy()

    def safe_score(series, ascending=True, max_score=10):
        """Rank values into 1-10 scores."""
        valid = series.replace([np.inf, -np.inf], np.nan).dropna()
        if len(valid) == 0:
            return pd.Series(5, index=series.index)
        ranked = valid.rank(pct=True, ascending=ascending)
        return (ranked * (max_score - 1) + 1).reindex(series.index).fillna(5)

    # Growth score (higher is better)
    scored["growth_score"] = safe_score(scored["revenue_growth"], ascending=True)

    # Profitability score
    scored["profit_score"] = safe_score(scored["gross_margin"], ascending=True)

    # Valuation score (lower PE is better for value)
    pe_valid = scored["pe_ratio"].replace(0, np.nan)
    scored["valuation_score"] = safe_score(pe_valid, ascending=False)

    # Financial strength
    scored["strength_score"] = safe_score(scored["current_ratio"], ascending=True)

    # Institutional validation
    scored["inst_score"] = safe_score(scored["institutional_ownership"], ascending=True)

    # Composite score (weighted average)
    scored["composite_score"] = (
        scored["growth_score"] * 0.30 +
        scored["profit_score"] * 0.20 +
        scored["valuation_score"] * 0.15 +
        scored["strength_score"] * 0.15 +
        scored["inst_score"] * 0.20
    ).round(1)

    return scored


# --- SEC EDGAR Filings ---

def fetch_sec_filings(ticker: str, filing_type: str = "10-K", count: int = 5) -> list[dict]:
    """Fetch recent SEC filings for a company."""
    try:
        # Get CIK from ticker
        url = f"https://efts.sec.gov/LATEST/search-index?q=%22{ticker}%22&dateRange=custom&startdt=2020-01-01&enddt={datetime.now().strftime('%Y-%m-%d')}&forms={filing_type}"
        # Use the full-text search API
        search_url = f"https://efts.sec.gov/LATEST/search-index?q={ticker}&forms={filing_type}&dateRange=custom&startdt=2020-01-01"

        # Simpler approach: use company tickers endpoint
        tickers_url = "https://www.sec.gov/files/company_tickers.json"
        resp = requests.get(tickers_url, headers=SEC_HEADERS, timeout=10)
        if resp.status_code != 200:
            return []

        tickers_data = resp.json()
        cik = None
        for entry in tickers_data.values():
            if entry.get("ticker", "").upper() == ticker.upper():
                cik = str(entry["cik_str"]).zfill(10)
                break

        if not cik:
            return []

        # Fetch filings
        filings_url = f"https://data.sec.gov/submissions/CIK{cik}.json"
        resp = requests.get(filings_url, headers=SEC_HEADERS, timeout=10)
        if resp.status_code != 200:
            return []

        data = resp.json()
        recent = data.get("filings", {}).get("recent", {})
        forms = recent.get("form", [])
        dates = recent.get("filingDate", [])
        accessions = recent.get("accessionNumber", [])
        descriptions = recent.get("primaryDocDescription", [])

        results = []
        for i, form in enumerate(forms):
            if form == filing_type and len(results) < count:
                results.append({
                    "form": form,
                    "date": dates[i] if i < len(dates) else "N/A",
                    "accession": accessions[i] if i < len(accessions) else "N/A",
                    "description": descriptions[i] if i < len(descriptions) else "N/A",
                    "url": f"https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK={cik}&type={filing_type}&dateb=&owner=include&count=10",
                })
        return results
    except Exception as e:
        print(f"SEC EDGAR error for {ticker}: {e}")
        return []


def fetch_insider_trades(ticker: str) -> list[dict]:
    """Fetch recent insider trades from SEC Form 4 filings."""
    try:
        tickers_url = "https://www.sec.gov/files/company_tickers.json"
        resp = requests.get(tickers_url, headers=SEC_HEADERS, timeout=10)
        if resp.status_code != 200:
            return []

        tickers_data = resp.json()
        cik = None
        for entry in tickers_data.values():
            if entry.get("ticker", "").upper() == ticker.upper():
                cik = str(entry["cik_str"]).zfill(10)
                break

        if not cik:
            return []

        filings_url = f"https://data.sec.gov/submissions/CIK{cik}.json"
        resp = requests.get(filings_url, headers=SEC_HEADERS, timeout=10)
        if resp.status_code != 200:
            return []

        data = resp.json()
        recent = data.get("filings", {}).get("recent", {})
        forms = recent.get("form", [])
        dates = recent.get("filingDate", [])

        results = []
        for i, form in enumerate(forms):
            if form in ("4", "4/A") and len(results) < 10:
                results.append({
                    "form": form,
                    "date": dates[i] if i < len(dates) else "N/A",
                })
        return results
    except Exception:
        return []


def get_quarterly_financials(ticker: str) -> pd.DataFrame | None:
    """Get quarterly financial data for trend analysis."""
    try:
        stock = yf.Ticker(ticker)
        quarterly = stock.quarterly_financials
        if quarterly is not None and not quarterly.empty:
            return quarterly.T.sort_index()
        return None
    except Exception:
        return None


def get_balance_sheet(ticker: str) -> pd.DataFrame | None:
    """Get annual balance sheet data."""
    try:
        stock = yf.Ticker(ticker)
        bs = stock.balance_sheet
        if bs is not None and not bs.empty:
            return bs.T.sort_index()
        return None
    except Exception:
        return None


def get_cash_flow(ticker: str) -> pd.DataFrame | None:
    """Get annual cash flow data."""
    try:
        stock = yf.Ticker(ticker)
        cf = stock.cashflow
        if cf is not None and not cf.empty:
            return cf.T.sort_index()
        return None
    except Exception:
        return None
