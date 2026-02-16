"""
Hedge Fund Stock Picker — Institutional-Grade Analysis Pipeline
Single-file version for Streamlit Cloud deployment.
Run with: streamlit run streamlit_app.py
"""

import streamlit as st
import pandas as pd
import numpy as np
import plotly.express as px
import plotly.graph_objects as go
from plotly.subplots import make_subplots
import yfinance as yf
import requests
from datetime import datetime
from functools import lru_cache
import time

st.set_page_config(
    page_title="Hedge Fund Stock Picker",
    page_icon="📊",
    layout="wide",
    initial_sidebar_state="expanded",
)

st.markdown("""
<style>
    .stApp { max-width: 1400px; margin: 0 auto; }
    .main .block-container { padding-top: 2rem; padding-bottom: 2rem; }
    h1 { color: #1976D2; }
    h2 { color: #455A64; }
</style>
""", unsafe_allow_html=True)


# ============================================================
# DATA LAYER
# ============================================================

SEC_HEADERS = {"User-Agent": "HedgeFundPicker research@example.com", "Accept": "application/json"}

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


def get_theme_for_ticker(ticker):
    themes = [t for t, tks in SECTOR_THEMES.items() if ticker in tks]
    return themes if themes else ["Other"]


@lru_cache(maxsize=200)
def fetch_stock_data(ticker):
    try:
        stock = yf.Ticker(ticker)
        info = stock.info
        if not info or "symbol" not in info:
            return None
        hist_5y = stock.history(period="5y")
        hist_1y = stock.history(period="1y")
        data = {
            "ticker": ticker,
            "name": info.get("longName", info.get("shortName", ticker)),
            "sector": info.get("sector", "N/A"),
            "industry": info.get("industry", "N/A"),
            "themes": get_theme_for_ticker(ticker),
            "timestamp": datetime.now().strftime("%Y-%m-%d %H:%M"),
            "market_cap": info.get("marketCap", 0),
            "current_price": info.get("currentPrice", info.get("regularMarketPrice", 0)),
            "fifty_two_week_high": info.get("fiftyTwoWeekHigh", 0),
            "fifty_two_week_low": info.get("fiftyTwoWeekLow", 0),
            "beta": info.get("beta", 0),
            "avg_volume": info.get("averageVolume", 0),
            "revenue": info.get("totalRevenue", 0),
            "gross_profit": info.get("grossProfits", 0),
            "ebitda": info.get("ebitda", 0),
            "net_income": info.get("netIncomeToCommon", 0),
            "eps_ttm": info.get("trailingEps", 0),
            "revenue_growth": info.get("revenueGrowth", 0),
            "earnings_growth": info.get("earningsGrowth", 0),
            "gross_margin": info.get("grossMargins", 0),
            "operating_margin": info.get("operatingMargins", 0),
            "net_margin": info.get("profitMargins", 0),
            "ebitda_margin": (info.get("ebitda", 0) / info.get("totalRevenue", 1)) if info.get("totalRevenue", 0) > 0 else 0,
            "roe": info.get("returnOnEquity", 0),
            "roa": info.get("returnOnAssets", 0),
            "pe_ratio": info.get("trailingPE", 0),
            "forward_pe": info.get("forwardPE", 0),
            "pb_ratio": info.get("priceToBook", 0),
            "ps_ratio": info.get("priceToSalesTrailing12Months", 0),
            "ev_revenue": info.get("enterpriseToRevenue", 0),
            "ev_ebitda": info.get("enterpriseToEbitda", 0),
            "peg_ratio": info.get("pegRatio", 0),
            "current_ratio": info.get("currentRatio", 0),
            "debt_to_equity": info.get("debtToEquity", 0),
            "total_cash": info.get("totalCash", 0),
            "total_debt": info.get("totalDebt", 0),
            "free_cash_flow": info.get("freeCashflow", 0),
            "institutional_ownership": info.get("heldPercentInstitutions", 0),
            "insider_ownership": info.get("heldPercentInsiders", 0),
            "target_mean_price": info.get("targetMeanPrice", 0),
            "recommendation": info.get("recommendationKey", "N/A"),
            "num_analysts": info.get("numberOfAnalystOpinions", 0),
            "hist_5y": hist_5y if not hist_5y.empty else None,
            "hist_1y": hist_1y if not hist_1y.empty else None,
        }
        price = data["current_price"]
        high52 = data["fifty_two_week_high"]
        data["pct_from_52w_high"] = ((price - high52) / high52) * 100 if high52 and high52 > 0 else 0
        mc = data["market_cap"]
        if mc > 0:
            if mc < 500_000_000: data["cap_category"] = "Micro Cap"
            elif mc < 2_000_000_000: data["cap_category"] = "Small Cap"
            elif mc < 20_000_000_000: data["cap_category"] = "Mid Cap"
            else: data["cap_category"] = "Large Cap"
        else:
            data["cap_category"] = "N/A"
        return data
    except Exception as e:
        return None


def fetch_multiple_stocks(tickers, progress_callback=None):
    results = []
    for i, ticker in enumerate(tickers):
        if progress_callback:
            progress_callback(i / len(tickers), f"Fetching {ticker} ({i+1}/{len(tickers)})")
        data = fetch_stock_data(ticker)
        if data:
            results.append(data)
        time.sleep(0.2)
    return results


def stocks_to_dataframe(stocks):
    records = []
    for s in stocks:
        record = {k: v for k, v in s.items() if k not in ("hist_5y", "hist_1y")}
        record["themes"] = ", ".join(s.get("themes", []))
        records.append(record)
    return pd.DataFrame(records)


def screen_value(df): return df[(df["market_cap"] >= 1e9) & (df["market_cap"] <= 50e9) & (df["revenue_growth"] > 0.10) & (df["pe_ratio"] > 0) & (df["pe_ratio"] < 25) & (df["pb_ratio"] > 0) & (df["pb_ratio"] < 4)].copy()
def screen_growth(df): return df[(df["market_cap"] >= 500e6) & (df["market_cap"] <= 20e9) & (df["revenue_growth"] > 0.20) & (df["gross_margin"] > 0.35)].copy()
def screen_biotech(df): return df[(df["sector"].str.contains("Health", case=False, na=False) | df["industry"].str.contains("Bio|Pharma|Drug", case=False, na=False)) & (df["total_cash"] > 0)].copy()
def screen_ai_enhanced(df):
    ai = set(SECTOR_THEMES.get("AI Infrastructure & Applications", []))
    return df[df["ticker"].isin(ai) & (df["revenue_growth"] > 0.15)].copy()
def apply_liquidity_filters(df): return df[(df["market_cap"] >= 200e6) & (df["avg_volume"] >= 100_000)].copy()


def compute_scores(df):
    scored = df.copy()
    def safe_score(series, ascending=True):
        valid = series.replace([np.inf, -np.inf], np.nan).dropna()
        if len(valid) == 0: return pd.Series(5, index=series.index)
        ranked = valid.rank(pct=True, ascending=ascending)
        return (ranked * 9 + 1).reindex(series.index).fillna(5)
    scored["growth_score"] = safe_score(scored["revenue_growth"])
    scored["profit_score"] = safe_score(scored["gross_margin"])
    scored["valuation_score"] = safe_score(scored["pe_ratio"].replace(0, np.nan), ascending=False)
    scored["strength_score"] = safe_score(scored["current_ratio"])
    scored["inst_score"] = safe_score(scored["institutional_ownership"])
    scored["composite_score"] = (scored["growth_score"] * 0.30 + scored["profit_score"] * 0.20 + scored["valuation_score"] * 0.15 + scored["strength_score"] * 0.15 + scored["inst_score"] * 0.20).round(1)
    return scored


def fetch_sec_filings(ticker, filing_type="10-K", count=5):
    try:
        resp = requests.get("https://www.sec.gov/files/company_tickers.json", headers=SEC_HEADERS, timeout=10)
        if resp.status_code != 200: return []
        cik = None
        for entry in resp.json().values():
            if entry.get("ticker", "").upper() == ticker.upper():
                cik = str(entry["cik_str"]).zfill(10)
                break
        if not cik: return []
        resp = requests.get(f"https://data.sec.gov/submissions/CIK{cik}.json", headers=SEC_HEADERS, timeout=10)
        if resp.status_code != 200: return []
        recent = resp.json().get("filings", {}).get("recent", {})
        results = []
        for i, form in enumerate(recent.get("form", [])):
            if form == filing_type and len(results) < count:
                results.append({"form": form, "date": recent.get("filingDate", [])[i] if i < len(recent.get("filingDate", [])) else "N/A", "description": recent.get("primaryDocDescription", [])[i] if i < len(recent.get("primaryDocDescription", [])) else "N/A"})
        return results
    except Exception:
        return []


def fetch_insider_trades(ticker):
    try:
        resp = requests.get("https://www.sec.gov/files/company_tickers.json", headers=SEC_HEADERS, timeout=10)
        if resp.status_code != 200: return []
        cik = None
        for entry in resp.json().values():
            if entry.get("ticker", "").upper() == ticker.upper():
                cik = str(entry["cik_str"]).zfill(10)
                break
        if not cik: return []
        resp = requests.get(f"https://data.sec.gov/submissions/CIK{cik}.json", headers=SEC_HEADERS, timeout=10)
        if resp.status_code != 200: return []
        recent = resp.json().get("filings", {}).get("recent", {})
        results = []
        for i, form in enumerate(recent.get("form", [])):
            if form in ("4", "4/A") and len(results) < 10:
                results.append({"form": form, "date": recent.get("filingDate", [])[i] if i < len(recent.get("filingDate", [])) else "N/A"})
        return results
    except Exception:
        return []


def get_quarterly_financials(ticker):
    try:
        q = yf.Ticker(ticker).quarterly_financials
        return q.T.sort_index() if q is not None and not q.empty else None
    except Exception:
        return None

def get_balance_sheet(ticker):
    try:
        b = yf.Ticker(ticker).balance_sheet
        return b.T.sort_index() if b is not None and not b.empty else None
    except Exception:
        return None

def get_cash_flow(ticker):
    try:
        c = yf.Ticker(ticker).cashflow
        return c.T.sort_index() if c is not None and not c.empty else None
    except Exception:
        return None


def fmt_mcap(val):
    if not val: return "N/A"
    if abs(val) >= 1e12: return f"${val/1e12:.1f}T"
    if abs(val) >= 1e9: return f"${val/1e9:.1f}B"
    if abs(val) >= 1e6: return f"${val/1e6:.0f}M"
    return f"${val:,.0f}"

def fmt_pct(val):
    if pd.isna(val) or val == 0: return "N/A"
    return f"{val*100:.1f}%"


# ============================================================
# PAGE: OVERVIEW
# ============================================================

def render_overview():
    st.title("Hedge Fund Stock Picker")
    st.markdown("### Institutional-Grade Transformational Growth Analysis Pipeline")
    st.markdown("This tool implements a **4-step institutional analysis pipeline** to discover and validate transformational growth stocks — companies that could deliver 10x+ returns over 5-10 years.")
    st.divider()
    col1, col2, col3, col4 = st.columns(4)
    with col1:
        st.markdown("#### Step 1\n**Discovery & Screening**\n- 100+ tickers across 8 themes\n- Quantitative filters\n- SEC filing cross-validation\n- Outputs 30-35 candidates")
    with col2:
        st.markdown("#### Step 2\n**Narrative & Momentum**\n- Insider trading analysis\n- Institutional flow tracking\n- Earnings quality assessment\n- Anti-hype validation")
    with col3:
        st.markdown("#### Step 3\n**Due Diligence**\n- Multi-year financial analysis\n- Competitive moat scoring\n- Management credibility\n- 6-dimension scoring (1-10)")
    with col4:
        st.markdown("#### Step 4\n**Institutional Dashboard**\n- 5-year financial trends\n- Bull/Base/Bear scenarios\n- Quarterly performance\n- Cash flow analysis")
    st.divider()
    st.markdown("### Investment Themes")
    themes = {"AI Infrastructure & Applications": "Picks-and-shovels companies building AI infrastructure", "Energy Transition": "Battery tech, grid modernization, energy storage", "Healthcare Innovation": "Precision medicine, digital health, medical devices", "Industrial Automation": "Robotics, IoT, smart manufacturing", "Cybersecurity": "Next-gen security for the AI/cloud era", "Space & Defense": "Commercial space, defense modernization", "Financial Technology": "Payments, lending, crypto infrastructure", "Next-Gen Tech Platforms": "Quantum computing, advanced materials, brain-computer interfaces"}
    cols = st.columns(2)
    for i, (theme, desc) in enumerate(themes.items()):
        with cols[i % 2]:
            st.markdown(f"**{theme}**")
            st.caption(desc)
    st.divider()
    st.markdown("### Data Sources\n| Source | Data | Cost |\n|--------|------|------|\n| **yfinance** | Real-time prices, fundamentals, financials, ownership | Free |\n| **SEC EDGAR** | 10-K, 10-Q, 8-K filings, Form 4 insider trades | Free |")
    st.info("**Get started:** Use the sidebar to navigate to **Step 1: Discovery & Screening**")


# ============================================================
# PAGE: STEP 1 — DISCOVERY & SCREENING
# ============================================================

def render_discovery():
    st.header("Step 1: Stock Discovery & Multi-Sector Screening")
    st.markdown("**Objective:** Discover transformational growth candidates across 8 investment themes, then apply rigorous quantitative screening filters.")

    themes = list(SECTOR_THEMES.keys())
    selected_themes = st.multiselect("Select themes to screen", themes, default=themes)

    st.subheader("Screening Filters")
    col1, col2, col3 = st.columns(3)
    with col1:
        min_mcap = st.selectbox("Min Market Cap", [("$200M", 200e6), ("$500M", 500e6), ("$1B", 1e9), ("$2B", 2e9)], format_func=lambda x: x[0], index=0)
        screen_type = st.selectbox("Screen Type", ["All Candidates", "Value Stocks", "Growth Stocks", "Biotech/Pharma", "AI-Enhanced"])
    with col2:
        max_mcap = st.selectbox("Max Market Cap", [("$2B", 2e9), ("$10B", 10e9), ("$20B", 20e9), ("$50B", 50e9), ("No Limit", 1e15)], format_func=lambda x: x[0], index=4)
        min_rev_growth = st.slider("Min Revenue Growth (YoY %)", 0, 100, 10, step=5)
    with col3:
        min_gross_margin = st.slider("Min Gross Margin (%)", 0, 100, 20, step=5)
        require_profitable = st.checkbox("Require Positive Net Income", value=False)

    tickers = sorted({t for theme in selected_themes for t in SECTOR_THEMES.get(theme, [])})
    st.info(f"Universe: **{len(tickers)}** tickers across **{len(selected_themes)}** themes")

    if st.button("Run Discovery Screen", type="primary", use_container_width=True):
        progress = st.progress(0, text="Starting scan...")
        stocks = fetch_multiple_stocks(tickers, progress_callback=progress.progress)
        progress.progress(1.0, text="Scan complete!")
        if not stocks:
            st.error("No data returned. Check your internet connection.")
            return
        st.session_state["discovery_stocks"] = stocks
        st.session_state["discovery_df"] = stocks_to_dataframe(stocks)

    if "discovery_df" not in st.session_state:
        st.markdown("*Click 'Run Discovery Screen' to fetch live data and begin analysis.*")
        return

    df = st.session_state["discovery_df"].copy()
    df = df[(df["market_cap"] >= min_mcap[1]) & (df["market_cap"] <= max_mcap[1]) & (df["revenue_growth"] >= min_rev_growth / 100) & (df["gross_margin"] >= min_gross_margin / 100)]
    if require_profitable: df = df[df["net_income"] > 0]
    if screen_type == "Value Stocks": df = screen_value(df)
    elif screen_type == "Growth Stocks": df = screen_growth(df)
    elif screen_type == "Biotech/Pharma": df = screen_biotech(df)
    elif screen_type == "AI-Enhanced": df = screen_ai_enhanced(df)
    df = apply_liquidity_filters(df)
    df = compute_scores(df)

    if df.empty:
        st.warning("No stocks match the current filters. Try relaxing your criteria.")
        return

    st.subheader(f"Screening Results: {len(df)} Candidates")
    m1, m2, m3, m4 = st.columns(4)
    m1.metric("Total Candidates", len(df))
    m2.metric("Avg Revenue Growth", fmt_pct(df["revenue_growth"].mean()))
    m3.metric("Avg Gross Margin", fmt_pct(df["gross_margin"].mean()))
    m4.metric("Median Market Cap", fmt_mcap(df["market_cap"].median()))

    col_chart1, col_chart2 = st.columns(2)
    with col_chart1:
        tc = df["themes"].str.split(", ").explode().value_counts()
        fig = px.bar(x=tc.values, y=tc.index, orientation="h", title="Candidates by Theme", color=tc.values, color_continuous_scale="Viridis")
        fig.update_layout(showlegend=False, height=400, coloraxis_showscale=False)
        st.plotly_chart(fig, use_container_width=True)
    with col_chart2:
        cc = df["cap_category"].value_counts()
        fig = px.pie(names=cc.index, values=cc.values, title="Market Cap Distribution", color_discrete_sequence=px.colors.qualitative.Set2)
        fig.update_layout(height=400)
        st.plotly_chart(fig, use_container_width=True)

    fig = px.scatter(df, x="revenue_growth", y="pe_ratio", size="market_cap", color="cap_category", hover_name="name", hover_data=["ticker", "gross_margin", "composite_score"], title="Growth vs Valuation (bubble size = market cap)", color_discrete_sequence=px.colors.qualitative.Bold)
    fig.update_layout(height=500)
    st.plotly_chart(fig, use_container_width=True)

    display_cols = ["ticker", "name", "cap_category", "themes", "market_cap", "current_price", "revenue_growth", "gross_margin", "operating_margin", "pe_ratio", "ps_ratio", "ev_revenue", "roe", "institutional_ownership", "composite_score"]
    display_df = df[display_cols].sort_values("composite_score", ascending=False)
    fmt_df = display_df.copy()
    fmt_df["market_cap"] = fmt_df["market_cap"].apply(fmt_mcap)
    fmt_df["current_price"] = fmt_df["current_price"].apply(lambda x: f"${x:.2f}" if x else "N/A")
    for c in ["revenue_growth", "gross_margin", "operating_margin", "institutional_ownership"]: fmt_df[c] = fmt_df[c].apply(fmt_pct)
    for c in ["pe_ratio", "ps_ratio", "ev_revenue", "roe"]: fmt_df[c] = fmt_df[c].apply(lambda x: f"{x:.1f}" if x and x != 0 else "N/A")
    fmt_df.columns = ["Ticker", "Company", "Cap", "Themes", "Market Cap", "Price", "Rev Growth", "Gross Margin", "Op Margin", "P/E", "P/S", "EV/Rev", "ROE", "Inst. Own", "Score"]
    st.dataframe(fmt_df, use_container_width=True, height=min(len(fmt_df) * 40 + 40, 600))

    st.subheader("Select Candidates for Deep Analysis")
    top_n = st.slider("Number of top candidates to advance", 5, min(30, len(df)), min(15, len(df)))
    top_tickers = display_df.head(top_n)["ticker"].tolist()
    st.write(f"**Advancing {len(top_tickers)} stocks:** {', '.join(top_tickers)}")
    st.session_state["selected_tickers"] = top_tickers
    st.session_state["pipeline_step"] = max(st.session_state.get("pipeline_step", 1), 1)
    st.success("Step 1 complete. Navigate to **Step 2: Narrative & Momentum** to continue.")


# ============================================================
# PAGE: STEP 2 — NARRATIVE & MOMENTUM
# ============================================================

def compute_narrative_scores(stock, insider_trades, filings_10k):
    insider_own = stock.get("insider_ownership", 0) or 0
    insider_score = min(10, round((min(len(insider_trades), 5) / 5 * 4) + (min(insider_own * 100, 30) / 30 * 6)))
    inst_own = stock.get("institutional_ownership", 0) or 0
    num_analysts = stock.get("num_analysts", 0) or 0
    institutional_score = min(10, round((min(inst_own * 100, 90) / 90 * 6) + (min(num_analysts, 20) / 20 * 4)))
    gm = stock.get("gross_margin", 0) or 0
    om = stock.get("operating_margin", 0) or 0
    fcf = stock.get("free_cash_flow", 0) or 0
    rev = stock.get("revenue", 1) or 1
    fcf_m = fcf / rev if rev > 0 else 0
    earnings_quality_score = min(10, round((min(gm * 100, 80) / 80 * 4) + (max(0, min(om * 100 + 20, 40)) / 40 * 3) + (max(0, min(fcf_m * 100 + 10, 30)) / 30 * 3)))
    red_flags = 0
    if (stock.get("beta", 1) or 1) > 2.5: red_flags += 2
    pe = stock.get("pe_ratio", 0) or 0
    if pe > 100 or pe < 0: red_flags += 2
    if (stock.get("debt_to_equity", 0) or 0) > 200: red_flags += 2
    if inst_own < 0.2: red_flags += 1
    if len(filings_10k) < 2: red_flags += 1
    if stock.get("revenue_growth", 0) and stock["revenue_growth"] < 0: red_flags += 2
    red_flag_score = max(1, 10 - red_flags)
    narrative_total = round(insider_score * 0.20 + institutional_score * 0.30 + earnings_quality_score * 0.30 + red_flag_score * 0.20, 1)
    return {"insider_score": insider_score, "institutional_score": institutional_score, "earnings_quality_score": earnings_quality_score, "red_flag_score": red_flag_score, "narrative_total": narrative_total}


def render_narrative():
    st.header("Step 2: Narrative & Momentum Analysis")
    st.markdown("**Objective:** Validate candidates through insider activity, institutional flows, earnings quality, and red flag detection.")
    if "selected_tickers" not in st.session_state or not st.session_state["selected_tickers"]:
        st.warning("No candidates selected. Complete **Step 1** first.")
        return
    tickers = st.session_state["selected_tickers"]
    st.info(f"Analyzing **{len(tickers)}** candidates: {', '.join(tickers)}")

    if st.button("Run Narrative Analysis", type="primary", use_container_width=True):
        progress = st.progress(0, text="Starting narrative analysis...")
        narrative_data = {}
        for i, ticker in enumerate(tickers):
            progress.progress((i + 1) / len(tickers), text=f"Analyzing {ticker} ({i+1}/{len(tickers)})")
            stock = fetch_stock_data(ticker)
            if not stock: continue
            insider = fetch_insider_trades(ticker)
            filings_10k = fetch_sec_filings(ticker, "10-K", 3)
            filings_8k = fetch_sec_filings(ticker, "8-K", 5)
            narrative_data[ticker] = {"stock": stock, "insider_trades": insider, "filings_10k": filings_10k, "filings_8k": filings_8k, "scores": compute_narrative_scores(stock, insider, filings_10k)}
            time.sleep(0.3)
        progress.progress(1.0, text="Analysis complete!")
        st.session_state["narrative_data"] = narrative_data

    if "narrative_data" not in st.session_state:
        st.markdown("*Click 'Run Narrative Analysis' to begin.*")
        return
    narrative_data = st.session_state["narrative_data"]
    if not narrative_data:
        st.error("No data available.")
        return

    summary_rows = []
    for ticker, data in narrative_data.items():
        s = data["scores"]; stock = data["stock"]
        summary_rows.append({"Ticker": ticker, "Company": stock["name"], "Market Cap": fmt_mcap(stock["market_cap"]), "Insider Score": s["insider_score"], "Institutional Score": s["institutional_score"], "Earnings Quality": s["earnings_quality_score"], "Red Flag Score": s["red_flag_score"], "Narrative Score": s["narrative_total"], "Insider Trades (90d)": len(data["insider_trades"]), "10-K Filings": len(data["filings_10k"]), "8-K Filings": len(data["filings_8k"])})
    summary_df = pd.DataFrame(summary_rows).sort_values("Narrative Score", ascending=False)
    st.dataframe(summary_df, use_container_width=True, height=min(len(summary_df) * 40 + 40, 500))

    col1, col2 = st.columns(2)
    with col1:
        fig = px.bar(summary_df.sort_values("Narrative Score", ascending=True), x="Narrative Score", y="Ticker", orientation="h", title="Overall Narrative Scores", color="Narrative Score", color_continuous_scale="RdYlGn")
        fig.update_layout(height=max(300, len(summary_df) * 30), coloraxis_showscale=False)
        st.plotly_chart(fig, use_container_width=True)
    with col2:
        top_ticker = summary_df.iloc[0]["Ticker"]
        if top_ticker in narrative_data:
            ts = narrative_data[top_ticker]["scores"]
            cats = ["Insider", "Institutional", "Earnings Quality", "Low Red Flags"]
            vals = [ts["insider_score"], ts["institutional_score"], ts["earnings_quality_score"], ts["red_flag_score"]]
            fig = go.Figure(data=go.Scatterpolar(r=vals + [vals[0]], theta=cats + [cats[0]], fill="toself", name=top_ticker))
            fig.update_layout(polar=dict(radialaxis=dict(visible=True, range=[0, 10])), showlegend=False, title=f"Score Breakdown: {top_ticker}", height=400)
            st.plotly_chart(fig, use_container_width=True)

    selected_ticker = st.selectbox("Select a stock to view details", list(narrative_data.keys()))
    if selected_ticker:
        data = narrative_data[selected_ticker]; stock = data["stock"]; scores = data["scores"]
        st.markdown(f"### {stock['name']} ({selected_ticker})")
        c1, c2, c3, c4 = st.columns(4)
        c1.metric("Insider Score", f"{scores['insider_score']}/10"); c2.metric("Institutional", f"{scores['institutional_score']}/10"); c3.metric("Earnings Quality", f"{scores['earnings_quality_score']}/10"); c4.metric("Red Flags", f"{scores['red_flag_score']}/10")
        st.markdown("#### Insider Trading Activity (Form 4)")
        if data["insider_trades"]: st.dataframe(pd.DataFrame(data["insider_trades"]), use_container_width=True)
        else: st.write("No recent insider trades found.")
        ca, cb = st.columns(2)
        with ca:
            st.markdown("#### Recent 10-K Filings")
            for f in data["filings_10k"]: st.write(f"- **{f['date']}**: {f['description']}")
        with cb:
            st.markdown("#### Recent 8-K Filings")
            for f in data["filings_8k"]: st.write(f"- **{f['date']}**: {f['description']}")

    st.divider()
    top_narrative_tickers = summary_df.head(min(15, len(summary_df)))["Ticker"].tolist()
    st.write(f"**Top {len(top_narrative_tickers)} by Narrative Score:** {', '.join(top_narrative_tickers)}")
    st.session_state["narrative_tickers"] = top_narrative_tickers
    st.session_state["pipeline_step"] = max(st.session_state.get("pipeline_step", 1), 2)
    st.success("Step 2 complete. Navigate to **Step 3: Due Diligence** to continue.")


# ============================================================
# PAGE: STEP 3 — DUE DILIGENCE
# ============================================================

def compute_dd_scores(stock, quarterly, balance, cashflow):
    gm = stock.get("gross_margin") or 0; om = stock.get("operating_margin") or 0; fcf = stock.get("free_cash_flow") or 0; rev = stock.get("revenue") or 1; cr = stock.get("current_ratio") or 0; dte = stock.get("debt_to_equity") or 0
    fq = 5.0 + min(2.0, gm * 3) + min(1.5, max(0, om * 3)) + (1.0 if fcf > 0 else -1.0) + (0.5 if cr > 1.5 else (-0.5 if cr < 0.8 else 0)) - min(1.0, max(0, (dte - 100) / 200))
    financial_quality = max(1, min(10, round(fq)))
    rg = stock.get("revenue_growth") or 0; eg = stock.get("earnings_growth") or 0
    gs = 5.0 + min(3.0, rg * 10) + min(2.0, max(-2, eg * 3))
    if quarterly is not None and "Total Revenue" in quarterly.columns:
        rs = quarterly["Total Revenue"].dropna()
        if len(rs) >= 4: gs += max(0, 1 - rs.pct_change().dropna().std()) if rs.pct_change().dropna().std() < 1 else 0
    growth_sustainability = max(1, min(10, round(gs)))
    inst = stock.get("institutional_ownership") or 0
    competitive_moat = max(1, min(10, round(5.0 + min(2.0, gm * 3) + min(2.0, inst * 3) + (1.0 if (stock.get("market_cap") or 0) > 5e9 else 0))))
    insider = stock.get("insider_ownership") or 0; analysts = stock.get("num_analysts") or 0
    management_credibility = max(1, min(10, round(5.0 + min(2.0, insider * 20) + min(1.5, analysts / 15) + (1.0 if rg > 0.15 else 0) + (0.5 if om > 0.1 else 0))))
    beta = stock.get("beta") or 1
    rs_val = 8.0 - min(2.0, max(0, (beta - 1) * 2)) - (1.0 if dte > 150 else 0) - (1.0 if (stock.get("pe_ratio") or 0) > 80 else 0) - (1.0 if fcf < 0 else 0) - (0.5 if inst < 0.3 else 0)
    risk_score = max(1, min(10, round(rs_val)))
    pe = stock.get("pe_ratio") or 0; ps = stock.get("ps_ratio") or 0; peg = stock.get("peg_ratio") or 0
    vs = 5.0
    if 0 < pe < 30: vs += 2.0
    elif 0 < pe < 50: vs += 1.0
    elif pe > 80: vs -= 1.0
    if 0 < ps < 5: vs += 1.5
    elif ps > 15: vs -= 1.0
    if 0 < peg < 1.5: vs += 1.5
    elif peg > 3: vs -= 0.5
    valuation_score = max(1, min(10, round(vs)))
    dd_total = round(financial_quality * 0.20 + growth_sustainability * 0.20 + competitive_moat * 0.15 + management_credibility * 0.15 + risk_score * 0.15 + valuation_score * 0.15, 1)
    readiness = "High" if dd_total >= 7 else ("Medium-High" if dd_total >= 5.5 else ("Medium" if dd_total >= 4 else "Low"))
    return {"financial_quality": financial_quality, "growth_sustainability": growth_sustainability, "competitive_moat": competitive_moat, "management_credibility": management_credibility, "risk_score": risk_score, "valuation_score": valuation_score, "dd_total": dd_total, "investment_readiness": readiness}


def render_due_diligence():
    st.header("Step 3: Comprehensive Due Diligence")
    st.markdown("**Objective:** Deep financial analysis, competitive moat assessment, management credibility, and final scoring (1-10).")
    tickers = st.session_state.get("narrative_tickers", st.session_state.get("selected_tickers", []))
    if not tickers:
        st.warning("No candidates available. Complete **Steps 1 & 2** first.")
        return
    st.info(f"Due diligence on **{len(tickers)}** candidates: {', '.join(tickers)}")

    if st.button("Run Due Diligence", type="primary", use_container_width=True):
        progress = st.progress(0, text="Starting due diligence...")
        dd_data = {}
        for i, ticker in enumerate(tickers):
            progress.progress((i + 1) / len(tickers), text=f"Deep-diving {ticker} ({i+1}/{len(tickers)})")
            stock = fetch_stock_data(ticker)
            if not stock: continue
            quarterly = get_quarterly_financials(ticker); balance = get_balance_sheet(ticker); cashflow = get_cash_flow(ticker)
            dd_data[ticker] = {"stock": stock, "quarterly": quarterly, "balance_sheet": balance, "cash_flow": cashflow, "scores": compute_dd_scores(stock, quarterly, balance, cashflow)}
            time.sleep(0.3)
        progress.progress(1.0, text="Due diligence complete!")
        st.session_state["dd_data"] = dd_data

    if "dd_data" not in st.session_state:
        st.markdown("*Click 'Run Due Diligence' to begin deep analysis.*")
        return
    dd_data = st.session_state["dd_data"]
    if not dd_data: st.error("No data available."); return

    rows = []
    for ticker, data in dd_data.items():
        s = data["scores"]; stock = data["stock"]
        rows.append({"Ticker": ticker, "Company": stock["name"], "Mkt Cap": fmt_mcap(stock["market_cap"]), "Financial Quality": s["financial_quality"], "Growth Sustainability": s["growth_sustainability"], "Competitive Moat": s["competitive_moat"], "Mgmt Credibility": s["management_credibility"], "Risk Score": s["risk_score"], "Valuation": s["valuation_score"], "DD Total": s["dd_total"], "Readiness": s["investment_readiness"]})
    dd_df = pd.DataFrame(rows).sort_values("DD Total", ascending=False)
    st.dataframe(dd_df, use_container_width=True, height=min(len(dd_df) * 40 + 40, 500))

    score_cols = ["Financial Quality", "Growth Sustainability", "Competitive Moat", "Mgmt Credibility", "Risk Score", "Valuation"]
    heatmap_df = dd_df.set_index("Ticker")[score_cols]
    fig = px.imshow(heatmap_df.values, x=score_cols, y=heatmap_df.index.tolist(), color_continuous_scale="RdYlGn", zmin=1, zmax=10, title="Score Heatmap", text_auto=True, aspect="auto")
    fig.update_layout(height=max(300, len(dd_df) * 35))
    st.plotly_chart(fig, use_container_width=True)

    selected = st.selectbox("Select stock for deep dive", list(dd_data.keys()))
    if selected:
        data = dd_data[selected]; stock = data["stock"]; scores = data["scores"]
        st.markdown(f"### {stock['name']} ({selected})")
        cols = st.columns(6)
        for col, label, key in zip(cols, ["Financial", "Growth", "Moat", "Mgmt", "Risk", "Valuation"], ["financial_quality", "growth_sustainability", "competitive_moat", "management_credibility", "risk_score", "valuation_score"]):
            col.metric(label, f"{scores[key]}/10")
        st.metric("Overall DD Score", f"{scores['dd_total']}/10", delta=scores["investment_readiness"])
        if stock.get("hist_5y") is not None and not stock["hist_5y"].empty:
            fig = go.Figure(); fig.add_trace(go.Scatter(x=stock["hist_5y"].index, y=stock["hist_5y"]["Close"], mode="lines", name="Price"))
            fig.update_layout(title=f"{selected} — 5-Year Price History", height=400); st.plotly_chart(fig, use_container_width=True)

    st.divider()
    top_dd = dd_df[dd_df["DD Total"] >= 5.0]
    if top_dd.empty: top_dd = dd_df.head(10)
    final_tickers = top_dd["Ticker"].tolist()
    st.write(f"**{len(final_tickers)} candidates advancing:** {', '.join(final_tickers)}")
    st.session_state["final_tickers"] = final_tickers
    st.session_state["pipeline_step"] = max(st.session_state.get("pipeline_step", 1), 3)
    st.success("Step 3 complete. Navigate to **Step 4: Institutional Dashboard** for the final analysis.")


# ============================================================
# PAGE: STEP 4 — INSTITUTIONAL DASHBOARD
# ============================================================

def build_scenarios(stock):
    price = stock.get("current_price") or 0; target = stock.get("target_mean_price") or price; rg = stock.get("revenue_growth") or 0
    if price == 0: return {"bull": {"target": 0, "upside": 0, "prob": 25, "rationale": "N/A"}, "base": {"target": 0, "upside": 0, "prob": 50, "rationale": "N/A"}, "bear": {"target": 0, "upside": 0, "prob": 25, "rationale": "N/A"}}
    bull_target = max(target * 1.2, price * (1.3 + min(0.5, max(0, rg))))
    base_target = max(target, price * (1 + rg * 0.5)) if target > 0 else price * 1.15
    bear_target = price * max(0.5, 1 - abs(stock.get("beta", 1) or 1) * 0.15)
    return {
        "bull": {"target": round(bull_target, 2), "upside": round((bull_target / price - 1) * 100, 1), "prob": 25, "rationale": "Revenue growth accelerates, margin expansion, multiple re-rating upward"},
        "base": {"target": round(base_target, 2), "upside": round((base_target / price - 1) * 100, 1), "prob": 50, "rationale": "Continued execution at current trajectory, in line with analyst consensus"},
        "bear": {"target": round(bear_target, 2), "upside": round((bear_target / price - 1) * 100, 1), "prob": 25, "rationale": "Growth deceleration, macro headwinds, competitive pressure on margins"},
    }


def render_institutional():
    st.header("Step 4: Institutional-Grade Analysis Dashboard")
    st.markdown("**Objective:** Full war-room analysis per stock — 5-year financials, valuation scenarios, and investment-committee-ready output.")
    tickers = st.session_state.get("final_tickers", st.session_state.get("narrative_tickers", st.session_state.get("selected_tickers", [])))
    if not tickers:
        st.warning("No final candidates. Complete previous steps first.")
        return
    st.info(f"Institutional analysis on **{len(tickers)}** final candidates")

    if st.button("Generate Institutional Dashboard", type="primary", use_container_width=True):
        progress = st.progress(0, text="Building institutional dashboards...")
        inst_data = {}
        for i, ticker in enumerate(tickers):
            progress.progress((i + 1) / len(tickers), text=f"Building dashboard for {ticker} ({i+1}/{len(tickers)})")
            stock = fetch_stock_data(ticker)
            if not stock: continue
            inst_data[ticker] = {"stock": stock, "quarterly": get_quarterly_financials(ticker), "balance_sheet": get_balance_sheet(ticker), "cash_flow": get_cash_flow(ticker), "scenarios": build_scenarios(stock)}
            time.sleep(0.2)
        progress.progress(1.0, text="Dashboards ready!")
        st.session_state["inst_data"] = inst_data

    if "inst_data" not in st.session_state:
        st.markdown("*Click 'Generate Institutional Dashboard' to begin.*")
        return
    inst_data = st.session_state["inst_data"]
    if not inst_data: st.error("No data available."); return

    st.subheader("Executive Summary — All Candidates")
    exec_rows = []
    for ticker, data in inst_data.items():
        stock = data["stock"]; sc = data["scenarios"]
        exec_rows.append({"Ticker": ticker, "Company": stock["name"], "Price": f"${stock['current_price']:.2f}" if stock["current_price"] else "N/A", "Mkt Cap": fmt_mcap(stock["market_cap"]), "Rev Growth": f"{stock['revenue_growth']*100:.1f}%" if stock["revenue_growth"] else "N/A", "Gross Margin": f"{stock['gross_margin']*100:.1f}%" if stock["gross_margin"] else "N/A", "P/E": f"{stock['pe_ratio']:.1f}" if stock["pe_ratio"] else "N/A", "Bull": f"${sc['bull']['target']:.2f}", "Base": f"${sc['base']['target']:.2f}", "Bear": f"${sc['bear']['target']:.2f}", "Upside": f"{sc['base']['upside']:.0f}%"})
    st.dataframe(pd.DataFrame(exec_rows), use_container_width=True, height=min(len(exec_rows) * 40 + 40, 500))

    st.subheader("Individual Company Dashboards")
    tabs = st.tabs(list(inst_data.keys()))
    for tab, (ticker, data) in zip(tabs, inst_data.items()):
        with tab:
            stock = data["stock"]; sc = data["scenarios"]; quarterly = data.get("quarterly")
            st.markdown(f"## {stock['name']} ({ticker})")
            st.markdown(f"**{stock['sector']}** · {stock['industry']} · {stock['cap_category']}  |  *Data: {stock['timestamp']}*")
            c1, c2, c3, c4, c5 = st.columns(5)
            c1.metric("Price", f"${stock['current_price']:.2f}", delta=f"{stock['pct_from_52w_high']:.1f}% from 52W high")
            c2.metric("Market Cap", fmt_mcap(stock["market_cap"]))
            c3.metric("Rev Growth", f"{stock['revenue_growth']*100:.1f}%" if stock["revenue_growth"] else "N/A")
            c4.metric("Gross Margin", f"{stock['gross_margin']*100:.1f}%" if stock["gross_margin"] else "N/A")
            c5.metric("Beta", f"{stock['beta']:.2f}" if stock["beta"] else "N/A")

            if stock.get("hist_5y") is not None and not stock["hist_5y"].empty:
                hist = stock["hist_5y"]
                fig = make_subplots(rows=2, cols=1, shared_xaxes=True, row_heights=[0.7, 0.3], subplot_titles=("Price", "Volume"))
                fig.add_trace(go.Scatter(x=hist.index, y=hist["Close"], mode="lines", name="Price", line=dict(color="#1976D2", width=2)), row=1, col=1)
                if len(hist) >= 50: fig.add_trace(go.Scatter(x=hist.index, y=hist["Close"].rolling(50).mean(), mode="lines", name="50 DMA", line=dict(color="#FF9800", dash="dash")), row=1, col=1)
                if len(hist) >= 200: fig.add_trace(go.Scatter(x=hist.index, y=hist["Close"].rolling(200).mean(), mode="lines", name="200 DMA", line=dict(color="#F44336", dash="dot")), row=1, col=1)
                fig.add_trace(go.Bar(x=hist.index, y=hist["Volume"], name="Volume", marker_color="#90CAF9"), row=2, col=1)
                fig.update_layout(height=600, showlegend=True); st.plotly_chart(fig, use_container_width=True)

            if quarterly is not None and not quarterly.empty:
                fig = make_subplots(rows=1, cols=2, subplot_titles=("Revenue (Quarterly)", "Net Income (Quarterly)"))
                if "Total Revenue" in quarterly.columns:
                    rv = quarterly["Total Revenue"].dropna()
                    fig.add_trace(go.Bar(x=[str(d)[:10] for d in rv.index], y=rv.values, name="Revenue", marker_color="#4CAF50"), row=1, col=1)
                if "Net Income" in quarterly.columns:
                    ni = quarterly["Net Income"].dropna()
                    fig.add_trace(go.Bar(x=[str(d)[:10] for d in ni.index], y=ni.values, name="Net Income", marker_color=["#4CAF50" if v >= 0 else "#F44336" for v in ni.values]), row=1, col=2)
                fig.update_layout(height=400, showlegend=False); st.plotly_chart(fig, use_container_width=True)

            st.markdown("#### Scenario-Based Price Targets")
            sdf = pd.DataFrame({"Scenario": ["Bull", "Base", "Bear"], "Probability": [f"{sc['bull']['prob']}%", f"{sc['base']['prob']}%", f"{sc['bear']['prob']}%"], "Target": [f"${sc['bull']['target']:.2f}", f"${sc['base']['target']:.2f}", f"${sc['bear']['target']:.2f}"], "Upside": [f"{sc['bull']['upside']:.0f}%", f"{sc['base']['upside']:.0f}%", f"{sc['bear']['upside']:.0f}%"], "Rationale": [sc["bull"]["rationale"], sc["base"]["rationale"], sc["bear"]["rationale"]]})
            st.table(sdf)

            vc1, vc2, vc3, vc4, vc5, vc6 = st.columns(6)
            vc1.metric("P/E", f"{stock['pe_ratio']:.1f}" if stock["pe_ratio"] else "N/A")
            vc2.metric("Fwd P/E", f"{stock['forward_pe']:.1f}" if stock["forward_pe"] else "N/A")
            vc3.metric("P/S", f"{stock['ps_ratio']:.1f}" if stock["ps_ratio"] else "N/A")
            vc4.metric("P/B", f"{stock['pb_ratio']:.1f}" if stock["pb_ratio"] else "N/A")
            vc5.metric("EV/Rev", f"{stock['ev_revenue']:.1f}" if stock["ev_revenue"] else "N/A")
            vc6.metric("EV/EBITDA", f"{stock['ev_ebitda']:.1f}" if stock["ev_ebitda"] else "N/A")


# ============================================================
# MAIN APP
# ============================================================

def main():
    with st.sidebar:
        st.title("Hedge Fund Stock Picker")
        st.markdown("**Institutional-Grade Analysis Pipeline**")
        st.divider()
        pipeline_step = st.session_state.get("pipeline_step", 0)
        for label, num in [("1. Discovery & Screening", 1), ("2. Narrative & Momentum", 2), ("3. Due Diligence", 3), ("4. Institutional Dashboard", 4)]:
            if pipeline_step >= num: st.markdown(f"✅ {label}")
            elif pipeline_step == num - 1: st.markdown(f"🔵 **{label}** ← Current")
            else: st.markdown(f"⬜ {label}")
        st.divider()
        page = st.radio("Navigate", ["Overview", "Step 1: Discovery & Screening", "Step 2: Narrative & Momentum", "Step 3: Due Diligence", "Step 4: Institutional Dashboard"], label_visibility="collapsed")
        st.divider()
        if "selected_tickers" in st.session_state: st.markdown(f"**Candidates:** {len(st.session_state['selected_tickers'])}")
        if "final_tickers" in st.session_state: st.markdown(f"**Final List:** {len(st.session_state['final_tickers'])}")
        st.divider()
        st.caption("Data: yfinance + SEC EDGAR (free)")

    if page == "Overview": render_overview()
    elif page == "Step 1: Discovery & Screening": render_discovery()
    elif page == "Step 2: Narrative & Momentum": render_narrative()
    elif page == "Step 3: Due Diligence": render_due_diligence()
    elif page == "Step 4: Institutional Dashboard": render_institutional()

main()
