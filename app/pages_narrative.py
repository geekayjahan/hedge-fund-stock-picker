"""
Step 2: Narrative & Momentum Analysis
Implements prompt 2 from the logic document.
Analyzes insider activity, institutional flows, earnings quality, and red flags.
"""

import streamlit as st
import pandas as pd
import plotly.express as px
import plotly.graph_objects as go
from data_fetcher import fetch_stock_data, fetch_insider_trades, fetch_sec_filings
import time


def render():
    st.header("Step 2: Narrative & Momentum Analysis")
    st.markdown("""
    **Objective:** Validate candidates through insider activity, institutional flows,
    earnings quality, and red flag detection — all cross-referenced with SEC filings.
    """)

    if "selected_tickers" not in st.session_state or not st.session_state["selected_tickers"]:
        st.warning("No candidates selected. Complete **Step 1** first.")
        return

    tickers = st.session_state["selected_tickers"]
    st.info(f"Analyzing **{len(tickers)}** candidates: {', '.join(tickers)}")

    # --- Fetch extended data ---
    if st.button("Run Narrative Analysis", type="primary", use_container_width=True):
        progress = st.progress(0, text="Starting narrative analysis...")
        narrative_data = {}

        for i, ticker in enumerate(tickers):
            progress.progress(
                (i + 1) / len(tickers),
                text=f"Analyzing {ticker} ({i+1}/{len(tickers)})"
            )

            stock = fetch_stock_data(ticker)
            if not stock:
                continue

            # Insider trades
            insider = fetch_insider_trades(ticker)

            # SEC filings
            filings_10k = fetch_sec_filings(ticker, "10-K", 3)
            filings_8k = fetch_sec_filings(ticker, "8-K", 5)

            # Build narrative profile
            narrative_data[ticker] = {
                "stock": stock,
                "insider_trades": insider,
                "filings_10k": filings_10k,
                "filings_8k": filings_8k,
                "scores": compute_narrative_scores(stock, insider, filings_10k),
            }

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

    # --- Summary Dashboard ---
    st.subheader("Narrative Score Overview")

    # Build summary table
    summary_rows = []
    for ticker, data in narrative_data.items():
        scores = data["scores"]
        stock = data["stock"]
        summary_rows.append({
            "Ticker": ticker,
            "Company": stock["name"],
            "Market Cap": format_mcap(stock["market_cap"]),
            "Insider Score": scores["insider_score"],
            "Institutional Score": scores["institutional_score"],
            "Earnings Quality": scores["earnings_quality_score"],
            "Red Flag Score": scores["red_flag_score"],
            "Narrative Score": scores["narrative_total"],
            "Insider Trades (90d)": len(data["insider_trades"]),
            "10-K Filings": len(data["filings_10k"]),
            "8-K Filings (recent)": len(data["filings_8k"]),
        })

    summary_df = pd.DataFrame(summary_rows).sort_values("Narrative Score", ascending=False)

    # Color-coded score display
    st.dataframe(
        summary_df,
        use_container_width=True,
        height=min(len(summary_df) * 40 + 40, 500),
    )

    # --- Score Distribution Chart ---
    col1, col2 = st.columns(2)

    with col1:
        fig = px.bar(
            summary_df.sort_values("Narrative Score", ascending=True),
            x="Narrative Score", y="Ticker",
            orientation="h",
            title="Overall Narrative Scores",
            color="Narrative Score",
            color_continuous_scale="RdYlGn",
        )
        fig.update_layout(height=max(300, len(summary_df) * 30), coloraxis_showscale=False)
        st.plotly_chart(fig, use_container_width=True)

    with col2:
        # Radar chart for top stock
        if summary_df.iloc[0]["Ticker"] in narrative_data:
            top_ticker = summary_df.iloc[0]["Ticker"]
            top_scores = narrative_data[top_ticker]["scores"]
            categories = ["Insider", "Institutional", "Earnings Quality", "Low Red Flags"]
            values = [
                top_scores["insider_score"],
                top_scores["institutional_score"],
                top_scores["earnings_quality_score"],
                top_scores["red_flag_score"],
            ]
            fig = go.Figure(data=go.Scatterpolar(
                r=values + [values[0]],
                theta=categories + [categories[0]],
                fill="toself",
                name=top_ticker,
            ))
            fig.update_layout(
                polar=dict(radialaxis=dict(visible=True, range=[0, 10])),
                showlegend=False,
                title=f"Score Breakdown: {top_ticker}",
                height=400,
            )
            st.plotly_chart(fig, use_container_width=True)

    # --- Per-Stock Detail ---
    st.subheader("Individual Stock Analysis")

    selected_ticker = st.selectbox(
        "Select a stock to view details",
        list(narrative_data.keys()),
    )

    if selected_ticker:
        data = narrative_data[selected_ticker]
        stock = data["stock"]
        scores = data["scores"]

        st.markdown(f"### {stock['name']} ({selected_ticker})")

        # Score cards
        c1, c2, c3, c4 = st.columns(4)
        c1.metric("Insider Score", f"{scores['insider_score']}/10")
        c2.metric("Institutional", f"{scores['institutional_score']}/10")
        c3.metric("Earnings Quality", f"{scores['earnings_quality_score']}/10")
        c4.metric("Red Flags", f"{scores['red_flag_score']}/10", help="Higher = fewer red flags")

        # Insider Trades
        st.markdown("#### Insider Trading Activity (Form 4)")
        trades = data["insider_trades"]
        if trades:
            trades_df = pd.DataFrame(trades)
            st.dataframe(trades_df, use_container_width=True)
        else:
            st.write("No recent insider trades found.")

        # SEC Filings
        col_a, col_b = st.columns(2)
        with col_a:
            st.markdown("#### Recent 10-K Filings")
            filings = data["filings_10k"]
            if filings:
                for f in filings:
                    st.write(f"- **{f['date']}**: {f['description']}")
            else:
                st.write("No 10-K filings found.")

        with col_b:
            st.markdown("#### Recent 8-K Filings")
            filings = data["filings_8k"]
            if filings:
                for f in filings:
                    st.write(f"- **{f['date']}**: {f['description']}")
            else:
                st.write("No 8-K filings found.")

        # Key Metrics
        st.markdown("#### Key Financial Indicators")
        mc1, mc2, mc3, mc4 = st.columns(4)
        mc1.metric("Revenue Growth", f"{stock['revenue_growth']*100:.1f}%" if stock['revenue_growth'] else "N/A")
        mc2.metric("Institutional Own.", f"{stock['institutional_ownership']*100:.1f}%" if stock['institutional_ownership'] else "N/A")
        mc3.metric("Insider Own.", f"{stock['insider_ownership']*100:.1f}%" if stock['insider_ownership'] else "N/A")
        mc4.metric("Analyst Target", f"${stock['target_mean_price']:.2f}" if stock['target_mean_price'] else "N/A")

        # Anti-hype assessment
        st.markdown("#### Anti-Hype Assessment")
        warnings = []
        if stock["beta"] and stock["beta"] > 2.5:
            warnings.append(f"High beta ({stock['beta']:.1f}) — high volatility / speculative")
        if stock["pe_ratio"] and stock["pe_ratio"] > 100:
            warnings.append(f"Extreme P/E ({stock['pe_ratio']:.0f}) — potentially overvalued")
        if stock["institutional_ownership"] and stock["institutional_ownership"] < 0.3:
            warnings.append(f"Low institutional ownership ({stock['institutional_ownership']*100:.0f}%) — limited smart money validation")
        if stock["revenue_growth"] and stock["revenue_growth"] < 0:
            warnings.append("Negative revenue growth — declining business")

        if warnings:
            for w in warnings:
                st.warning(w)
        else:
            st.success("No major hype red flags detected.")

    # --- Advance to next step ---
    st.divider()
    st.subheader("Advance Top Candidates")

    # Filter to top by narrative score
    top_narrative = summary_df.head(min(15, len(summary_df)))
    top_narrative_tickers = top_narrative["Ticker"].tolist()
    st.write(f"**Top {len(top_narrative_tickers)} by Narrative Score:** {', '.join(top_narrative_tickers)}")

    st.session_state["narrative_tickers"] = top_narrative_tickers
    st.session_state["pipeline_step"] = max(st.session_state.get("pipeline_step", 1), 2)
    st.success("Step 2 complete. Navigate to **Step 3: Due Diligence** to continue.")


def compute_narrative_scores(stock, insider_trades, filings_10k):
    """Compute narrative analysis scores based on available data."""
    # Insider score: based on number of insider trades and ownership
    insider_count = len(insider_trades)
    insider_own = stock.get("insider_ownership", 0) or 0
    insider_score = min(10, round(
        (min(insider_count, 5) / 5 * 4) +  # Activity (0-4)
        (min(insider_own * 100, 30) / 30 * 6)  # Ownership (0-6)
    ))

    # Institutional score
    inst_own = stock.get("institutional_ownership", 0) or 0
    num_analysts = stock.get("num_analysts", 0) or 0
    institutional_score = min(10, round(
        (min(inst_own * 100, 90) / 90 * 6) +  # Ownership (0-6)
        (min(num_analysts, 20) / 20 * 4)  # Coverage (0-4)
    ))

    # Earnings quality: margins, FCF, consistency
    gm = stock.get("gross_margin", 0) or 0
    om = stock.get("operating_margin", 0) or 0
    fcf = stock.get("free_cash_flow", 0) or 0
    rev = stock.get("revenue", 1) or 1
    fcf_margin = fcf / rev if rev > 0 else 0

    earnings_quality_score = min(10, round(
        (min(gm * 100, 80) / 80 * 4) +  # Gross margin (0-4)
        (max(0, min(om * 100 + 20, 40)) / 40 * 3) +  # Op margin (0-3, adjusted for negative)
        (max(0, min(fcf_margin * 100 + 10, 30)) / 30 * 3)  # FCF margin (0-3)
    ))

    # Red flag score (higher = fewer flags = better)
    red_flags = 0
    beta = stock.get("beta", 1) or 1
    pe = stock.get("pe_ratio", 0) or 0
    dte = stock.get("debt_to_equity", 0) or 0

    if beta > 2.5:
        red_flags += 2
    if pe > 100 or pe < 0:
        red_flags += 2
    if dte > 200:
        red_flags += 2
    if inst_own < 0.2:
        red_flags += 1
    if len(filings_10k) < 2:
        red_flags += 1
    if stock.get("revenue_growth", 0) and stock["revenue_growth"] < 0:
        red_flags += 2

    red_flag_score = max(1, 10 - red_flags)

    narrative_total = round(
        (insider_score * 0.20 +
         institutional_score * 0.30 +
         earnings_quality_score * 0.30 +
         red_flag_score * 0.20),
        1,
    )

    return {
        "insider_score": insider_score,
        "institutional_score": institutional_score,
        "earnings_quality_score": earnings_quality_score,
        "red_flag_score": red_flag_score,
        "narrative_total": narrative_total,
    }


def format_mcap(val):
    if val >= 1e12:
        return f"${val/1e12:.1f}T"
    if val >= 1e9:
        return f"${val/1e9:.1f}B"
    if val >= 1e6:
        return f"${val/1e6:.0f}M"
    return f"${val:,.0f}"
