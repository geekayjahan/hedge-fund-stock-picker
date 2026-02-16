"""
Step 3: Comprehensive Due Diligence Integration
Implements prompt 3 from the logic document.
Deep-dive scoring on top 10-15 candidates.
"""

import streamlit as st
import pandas as pd
import numpy as np
import plotly.express as px
import plotly.graph_objects as go
from plotly.subplots import make_subplots
from data_fetcher import (
    fetch_stock_data, get_quarterly_financials, get_balance_sheet,
    get_cash_flow, fetch_sec_filings,
)
import time


def render():
    st.header("Step 3: Comprehensive Due Diligence")
    st.markdown("""
    **Objective:** Deep financial analysis, competitive moat assessment, management credibility,
    and final scoring (1-10) for the top candidates.
    """)

    # Determine which tickers to analyze
    tickers = st.session_state.get("narrative_tickers",
              st.session_state.get("selected_tickers", []))

    if not tickers:
        st.warning("No candidates available. Complete **Steps 1 & 2** first.")
        return

    st.info(f"Due diligence on **{len(tickers)}** candidates: {', '.join(tickers)}")

    if st.button("Run Due Diligence", type="primary", use_container_width=True):
        progress = st.progress(0, text="Starting due diligence...")
        dd_data = {}

        for i, ticker in enumerate(tickers):
            progress.progress(
                (i + 1) / len(tickers),
                text=f"Deep-diving {ticker} ({i+1}/{len(tickers)})"
            )

            stock = fetch_stock_data(ticker)
            if not stock:
                continue

            quarterly = get_quarterly_financials(ticker)
            balance = get_balance_sheet(ticker)
            cashflow = get_cash_flow(ticker)
            filings = fetch_sec_filings(ticker, "10-K", 5)

            dd_scores = compute_dd_scores(stock, quarterly, balance, cashflow)

            dd_data[ticker] = {
                "stock": stock,
                "quarterly": quarterly,
                "balance_sheet": balance,
                "cash_flow": cashflow,
                "filings": filings,
                "scores": dd_scores,
            }

            time.sleep(0.3)

        progress.progress(1.0, text="Due diligence complete!")
        st.session_state["dd_data"] = dd_data

    if "dd_data" not in st.session_state:
        st.markdown("*Click 'Run Due Diligence' to begin deep analysis.*")
        return

    dd_data = st.session_state["dd_data"]
    if not dd_data:
        st.error("No data available.")
        return

    # --- Master Scorecard ---
    st.subheader("Due Diligence Scorecard")

    rows = []
    for ticker, data in dd_data.items():
        s = data["scores"]
        stock = data["stock"]
        rows.append({
            "Ticker": ticker,
            "Company": stock["name"],
            "Mkt Cap": format_mcap(stock["market_cap"]),
            "Financial Quality": s["financial_quality"],
            "Growth Sustainability": s["growth_sustainability"],
            "Competitive Moat": s["competitive_moat"],
            "Mgmt Credibility": s["management_credibility"],
            "Risk Score": s["risk_score"],
            "Valuation": s["valuation_score"],
            "DD Total": s["dd_total"],
            "Readiness": s["investment_readiness"],
        })

    dd_df = pd.DataFrame(rows).sort_values("DD Total", ascending=False)

    # Highlight readiness with colors
    st.dataframe(dd_df, use_container_width=True, height=min(len(dd_df) * 40 + 40, 500))

    # --- Score Heatmap ---
    score_cols = [
        "Financial Quality", "Growth Sustainability", "Competitive Moat",
        "Mgmt Credibility", "Risk Score", "Valuation",
    ]
    heatmap_df = dd_df.set_index("Ticker")[score_cols]

    fig = px.imshow(
        heatmap_df.values,
        x=score_cols,
        y=heatmap_df.index.tolist(),
        color_continuous_scale="RdYlGn",
        zmin=1, zmax=10,
        title="Score Heatmap Across All Dimensions",
        text_auto=True,
        aspect="auto",
    )
    fig.update_layout(height=max(300, len(dd_df) * 35))
    st.plotly_chart(fig, use_container_width=True)

    # --- Individual Deep Dive ---
    st.subheader("Individual Stock Deep Dive")

    selected = st.selectbox("Select stock for deep dive", list(dd_data.keys()))

    if selected:
        data = dd_data[selected]
        stock = data["stock"]
        scores = data["scores"]

        st.markdown(f"### {stock['name']} ({selected})")
        st.markdown(f"**Sector:** {stock['sector']} | **Industry:** {stock['industry']} | "
                    f"**Cap:** {format_mcap(stock['market_cap'])}")

        # Score breakdown
        st.markdown("#### Score Breakdown")
        cols = st.columns(6)
        labels = ["Financial\nQuality", "Growth\nSustain.", "Competitive\nMoat",
                  "Mgmt\nCredibility", "Risk\nScore", "Valuation"]
        score_keys = ["financial_quality", "growth_sustainability", "competitive_moat",
                     "management_credibility", "risk_score", "valuation_score"]
        for col, label, key in zip(cols, labels, score_keys):
            val = scores[key]
            color = "normal" if val >= 6 else ("off" if val >= 4 else "inverse")
            delta_color = color
            col.metric(label, f"{val}/10",
                      delta=f"{'Strong' if val >= 7 else 'Moderate' if val >= 5 else 'Weak'}")

        st.metric("Overall DD Score", f"{scores['dd_total']}/10",
                 delta=scores["investment_readiness"])

        # --- Financial Trends ---
        st.markdown("#### Financial Trend Analysis")

        # Price chart
        if stock.get("hist_5y") is not None and not stock["hist_5y"].empty:
            hist = stock["hist_5y"]
            fig = go.Figure()
            fig.add_trace(go.Scatter(
                x=hist.index, y=hist["Close"],
                mode="lines", name="Price",
                line=dict(color="#2196F3"),
            ))
            fig.update_layout(
                title=f"{selected} — 5-Year Price History",
                xaxis_title="Date", yaxis_title="Price ($)",
                height=400,
            )
            st.plotly_chart(fig, use_container_width=True)

        # Quarterly revenue/income trends
        quarterly = data.get("quarterly")
        if quarterly is not None and not quarterly.empty:
            st.markdown("#### Quarterly Financial Trends")

            # Try to plot key metrics
            fig = make_subplots(rows=1, cols=2,
                               subplot_titles=("Revenue", "Net Income"))

            if "Total Revenue" in quarterly.columns:
                fig.add_trace(go.Bar(
                    x=quarterly.index.astype(str),
                    y=quarterly["Total Revenue"],
                    name="Revenue",
                    marker_color="#4CAF50",
                ), row=1, col=1)

            if "Net Income" in quarterly.columns:
                colors = ["#4CAF50" if v >= 0 else "#F44336"
                         for v in quarterly["Net Income"]]
                fig.add_trace(go.Bar(
                    x=quarterly.index.astype(str),
                    y=quarterly["Net Income"],
                    name="Net Income",
                    marker_color=colors,
                ), row=1, col=2)

            fig.update_layout(height=400, showlegend=False)
            st.plotly_chart(fig, use_container_width=True)

        # Balance Sheet snapshot
        balance = data.get("balance_sheet")
        if balance is not None and not balance.empty:
            st.markdown("#### Balance Sheet Trends")
            bs_cols = [c for c in balance.columns if c in [
                "Total Assets", "Total Liabilities Net Minority Interest",
                "Stockholders Equity", "Total Debt", "Cash And Cash Equivalents",
            ]]
            if bs_cols:
                fig = go.Figure()
                for col in bs_cols:
                    fig.add_trace(go.Scatter(
                        x=balance.index.astype(str),
                        y=balance[col],
                        mode="lines+markers",
                        name=col,
                    ))
                fig.update_layout(
                    title="Balance Sheet Evolution",
                    height=400,
                    yaxis_title="USD",
                )
                st.plotly_chart(fig, use_container_width=True)

        # Cash Flow
        cashflow = data.get("cash_flow")
        if cashflow is not None and not cashflow.empty:
            st.markdown("#### Cash Flow Analysis")
            cf_cols = [c for c in cashflow.columns if c in [
                "Operating Cash Flow", "Free Cash Flow",
                "Capital Expenditure", "Investing Cash Flow",
            ]]
            if cf_cols:
                fig = go.Figure()
                for col in cf_cols:
                    fig.add_trace(go.Bar(
                        x=cashflow.index.astype(str),
                        y=cashflow[col],
                        name=col,
                    ))
                fig.update_layout(
                    title="Cash Flow Trends",
                    barmode="group",
                    height=400,
                    yaxis_title="USD",
                )
                st.plotly_chart(fig, use_container_width=True)

        # Key metrics summary
        st.markdown("#### Key Metrics Summary")
        metrics = {
            "Current Price": f"${stock['current_price']:.2f}" if stock['current_price'] else "N/A",
            "52W Range": f"${stock['fifty_two_week_low']:.2f} - ${stock['fifty_two_week_high']:.2f}",
            "% from 52W High": f"{stock['pct_from_52w_high']:.1f}%",
            "P/E (TTM)": f"{stock['pe_ratio']:.1f}" if stock['pe_ratio'] else "N/A",
            "P/S": f"{stock['ps_ratio']:.1f}" if stock['ps_ratio'] else "N/A",
            "EV/Revenue": f"{stock['ev_revenue']:.1f}" if stock['ev_revenue'] else "N/A",
            "EV/EBITDA": f"{stock['ev_ebitda']:.1f}" if stock['ev_ebitda'] else "N/A",
            "Gross Margin": f"{stock['gross_margin']*100:.1f}%" if stock['gross_margin'] else "N/A",
            "Operating Margin": f"{stock['operating_margin']*100:.1f}%" if stock['operating_margin'] else "N/A",
            "Net Margin": f"{stock['net_margin']*100:.1f}%" if stock['net_margin'] else "N/A",
            "ROE": f"{stock['roe']*100:.1f}%" if stock['roe'] else "N/A",
            "Debt/Equity": f"{stock['debt_to_equity']:.0f}%" if stock['debt_to_equity'] else "N/A",
            "Free Cash Flow": format_mcap(stock['free_cash_flow']) if stock['free_cash_flow'] else "N/A",
            "Inst. Ownership": f"{stock['institutional_ownership']*100:.1f}%" if stock['institutional_ownership'] else "N/A",
        }
        mc1, mc2 = st.columns(2)
        items = list(metrics.items())
        for k, v in items[:len(items)//2]:
            mc1.write(f"**{k}:** {v}")
        for k, v in items[len(items)//2:]:
            mc2.write(f"**{k}:** {v}")

    # --- Advance to final step ---
    st.divider()
    st.subheader("Final Candidates for Institutional Analysis")

    top_dd = dd_df[dd_df["DD Total"] >= 5.0]
    if top_dd.empty:
        top_dd = dd_df.head(10)

    final_tickers = top_dd["Ticker"].tolist()
    st.write(f"**{len(final_tickers)} candidates advancing:** {', '.join(final_tickers)}")

    st.session_state["final_tickers"] = final_tickers
    st.session_state["pipeline_step"] = max(st.session_state.get("pipeline_step", 1), 3)
    st.success("Step 3 complete. Navigate to **Step 4: Institutional Dashboard** for the final analysis.")


def compute_dd_scores(stock, quarterly, balance, cashflow):
    """Compute comprehensive due diligence scores."""

    # Financial Quality (accounting cleanliness, margins, FCF)
    gm = (stock.get("gross_margin") or 0)
    om = (stock.get("operating_margin") or 0)
    fcf = (stock.get("free_cash_flow") or 0)
    rev = (stock.get("revenue") or 1)
    cr = (stock.get("current_ratio") or 0)
    dte = (stock.get("debt_to_equity") or 0)

    fq = 5.0
    fq += min(2.0, gm * 3)  # Strong gross margins
    fq += min(1.5, max(0, om * 3))  # Positive operating margins
    fq += 1.0 if fcf > 0 else -1.0  # Positive FCF
    fq += 0.5 if cr > 1.5 else (-0.5 if cr < 0.8 else 0)
    fq -= min(1.0, max(0, (dte - 100) / 200))  # Penalize high debt
    financial_quality = max(1, min(10, round(fq)))

    # Growth Sustainability
    rg = (stock.get("revenue_growth") or 0)
    eg = (stock.get("earnings_growth") or 0)
    gs = 5.0
    gs += min(3.0, rg * 10)  # Revenue growth
    gs += min(2.0, max(-2, eg * 3))  # Earnings growth
    # Check quarterly consistency if available
    if quarterly is not None and "Total Revenue" in quarterly.columns:
        rev_series = quarterly["Total Revenue"].dropna()
        if len(rev_series) >= 4:
            growth_rates = rev_series.pct_change().dropna()
            consistency = 1 - growth_rates.std() if growth_rates.std() < 1 else 0
            gs += consistency
    growth_sustainability = max(1, min(10, round(gs)))

    # Competitive Moat (proxy: margins, institutional ownership, market position)
    inst = (stock.get("institutional_ownership") or 0)
    cm = 5.0
    cm += min(2.0, gm * 3)  # High margins suggest pricing power
    cm += min(2.0, inst * 3)  # Institutional validation
    cm += 1.0 if (stock.get("market_cap") or 0) > 5e9 else 0  # Scale advantage
    competitive_moat = max(1, min(10, round(cm)))

    # Management Credibility (proxy: insider ownership, analyst coverage, execution)
    insider = (stock.get("insider_ownership") or 0)
    analysts = (stock.get("num_analysts") or 0)
    mc = 5.0
    mc += min(2.0, insider * 20)  # Skin in the game
    mc += min(1.5, analysts / 15)  # Analyst coverage
    mc += 1.0 if rg > 0.15 else 0  # Execution on growth
    mc += 0.5 if om > 0.1 else 0  # Profitable execution
    management_credibility = max(1, min(10, round(mc)))

    # Risk Score (higher = lower risk = better)
    rs = 8.0
    beta = (stock.get("beta") or 1)
    rs -= min(2.0, max(0, (beta - 1) * 2))  # Beta risk
    rs -= 1.0 if dte > 150 else 0  # Leverage risk
    rs -= 1.0 if (stock.get("pe_ratio") or 0) > 80 else 0  # Valuation risk
    rs -= 1.0 if fcf < 0 else 0  # Cash burn risk
    rs -= 0.5 if inst < 0.3 else 0  # Low institutional validation
    risk_score = max(1, min(10, round(rs)))

    # Valuation Score
    pe = stock.get("pe_ratio") or 0
    ps = stock.get("ps_ratio") or 0
    peg = stock.get("peg_ratio") or 0
    vs = 5.0
    if 0 < pe < 30:
        vs += 2.0
    elif 0 < pe < 50:
        vs += 1.0
    elif pe > 80:
        vs -= 1.0
    if 0 < ps < 5:
        vs += 1.5
    elif ps > 15:
        vs -= 1.0
    if 0 < peg < 1.5:
        vs += 1.5
    elif peg > 3:
        vs -= 0.5
    valuation_score = max(1, min(10, round(vs)))

    # Total
    dd_total = round(
        financial_quality * 0.20 +
        growth_sustainability * 0.20 +
        competitive_moat * 0.15 +
        management_credibility * 0.15 +
        risk_score * 0.15 +
        valuation_score * 0.15,
        1,
    )

    # Investment readiness
    if dd_total >= 7:
        readiness = "High"
    elif dd_total >= 5.5:
        readiness = "Medium-High"
    elif dd_total >= 4:
        readiness = "Medium"
    else:
        readiness = "Low"

    return {
        "financial_quality": financial_quality,
        "growth_sustainability": growth_sustainability,
        "competitive_moat": competitive_moat,
        "management_credibility": management_credibility,
        "risk_score": risk_score,
        "valuation_score": valuation_score,
        "dd_total": dd_total,
        "investment_readiness": readiness,
    }


def format_mcap(val):
    if not val:
        return "N/A"
    if abs(val) >= 1e12:
        return f"${val/1e12:.1f}T"
    if abs(val) >= 1e9:
        return f"${val/1e9:.1f}B"
    if abs(val) >= 1e6:
        return f"${val/1e6:.0f}M"
    return f"${val:,.0f}"
