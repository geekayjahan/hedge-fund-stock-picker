"""
Step 4: Institutional-Grade Analysis Dashboard
Implements prompt 4 from the logic document.
Full war-room analysis per stock with 5-year financials, scenario analysis, catalyst timelines.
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
    st.header("Step 4: Institutional-Grade Analysis Dashboard")
    st.markdown("""
    **Objective:** Full war-room analysis for each final candidate — 5-year financials,
    valuation scenarios, competitive intelligence, catalyst timelines, and investment-committee-ready output.
    """)

    tickers = st.session_state.get("final_tickers",
              st.session_state.get("narrative_tickers",
              st.session_state.get("selected_tickers", [])))

    if not tickers:
        st.warning("No final candidates. Complete previous steps first.")
        return

    st.info(f"Institutional analysis on **{len(tickers)}** final candidates")

    if st.button("Generate Institutional Dashboard", type="primary", use_container_width=True):
        progress = st.progress(0, text="Building institutional dashboards...")
        inst_data = {}

        for i, ticker in enumerate(tickers):
            progress.progress(
                (i + 1) / len(tickers),
                text=f"Building dashboard for {ticker} ({i+1}/{len(tickers)})"
            )

            stock = fetch_stock_data(ticker)
            if not stock:
                continue

            quarterly = get_quarterly_financials(ticker)
            balance = get_balance_sheet(ticker)
            cashflow = get_cash_flow(ticker)

            inst_data[ticker] = {
                "stock": stock,
                "quarterly": quarterly,
                "balance_sheet": balance,
                "cash_flow": cashflow,
                "scenarios": build_scenarios(stock),
            }

            time.sleep(0.2)

        progress.progress(1.0, text="Dashboards ready!")
        st.session_state["inst_data"] = inst_data

    if "inst_data" not in st.session_state:
        st.markdown("*Click 'Generate Institutional Dashboard' to begin.*")
        return

    inst_data = st.session_state["inst_data"]
    if not inst_data:
        st.error("No data available.")
        return

    # --- Executive Summary Table ---
    st.subheader("Executive Summary — All Candidates")

    exec_rows = []
    for ticker, data in inst_data.items():
        stock = data["stock"]
        scenarios = data["scenarios"]
        exec_rows.append({
            "Ticker": ticker,
            "Company": stock["name"],
            "Price": f"${stock['current_price']:.2f}" if stock["current_price"] else "N/A",
            "Mkt Cap": fmt(stock["market_cap"]),
            "Rev Growth": f"{stock['revenue_growth']*100:.1f}%" if stock["revenue_growth"] else "N/A",
            "Gross Margin": f"{stock['gross_margin']*100:.1f}%" if stock["gross_margin"] else "N/A",
            "Op Margin": f"{stock['operating_margin']*100:.1f}%" if stock["operating_margin"] else "N/A",
            "P/E": f"{stock['pe_ratio']:.1f}" if stock["pe_ratio"] else "N/A",
            "EV/Rev": f"{stock['ev_revenue']:.1f}" if stock["ev_revenue"] else "N/A",
            "Beta": f"{stock['beta']:.2f}" if stock["beta"] else "N/A",
            "Inst Own": f"{stock['institutional_ownership']*100:.0f}%" if stock["institutional_ownership"] else "N/A",
            "Bull Target": f"${scenarios['bull']['target']:.2f}",
            "Base Target": f"${scenarios['base']['target']:.2f}",
            "Bear Target": f"${scenarios['bear']['target']:.2f}",
            "Upside (Base)": f"{scenarios['base']['upside']:.0f}%",
        })

    exec_df = pd.DataFrame(exec_rows)
    st.dataframe(exec_df, use_container_width=True, height=min(len(exec_df) * 40 + 40, 500))

    # --- Per-Stock Tabs ---
    st.subheader("Individual Company Dashboards")

    tabs = st.tabs(list(inst_data.keys()))

    for tab, (ticker, data) in zip(tabs, inst_data.items()):
        with tab:
            render_company_dashboard(ticker, data)


def render_company_dashboard(ticker, data):
    """Render full institutional dashboard for a single company."""
    stock = data["stock"]
    scenarios = data["scenarios"]
    quarterly = data.get("quarterly")
    balance = data.get("balance_sheet")
    cashflow = data.get("cash_flow")

    # --- Header ---
    st.markdown(f"## {stock['name']} ({ticker})")
    st.markdown(f"**{stock['sector']}** · {stock['industry']} · {stock['cap_category']}")
    st.markdown(f"*Data as of: {stock['timestamp']}*")

    # --- Executive Dashboard ---
    st.markdown("### Executive Dashboard")

    c1, c2, c3, c4, c5 = st.columns(5)
    c1.metric("Price", f"${stock['current_price']:.2f}",
              delta=f"{stock['pct_from_52w_high']:.1f}% from 52W high")
    c2.metric("Market Cap", fmt(stock["market_cap"]))
    c3.metric("Rev Growth", f"{stock['revenue_growth']*100:.1f}%" if stock["revenue_growth"] else "N/A")
    c4.metric("Gross Margin", f"{stock['gross_margin']*100:.1f}%" if stock["gross_margin"] else "N/A")
    c5.metric("Beta", f"{stock['beta']:.2f}" if stock["beta"] else "N/A")

    # --- Tab 1: Financial Dashboard ---
    st.markdown("### Financial Analysis Dashboard")

    # Price History
    if stock.get("hist_5y") is not None and not stock["hist_5y"].empty:
        hist = stock["hist_5y"]
        fig = make_subplots(rows=2, cols=1, shared_xaxes=True,
                           row_heights=[0.7, 0.3],
                           subplot_titles=("Price", "Volume"))
        fig.add_trace(go.Scatter(
            x=hist.index, y=hist["Close"],
            mode="lines", name="Price",
            line=dict(color="#1976D2", width=2),
        ), row=1, col=1)

        # 50-day and 200-day moving averages
        if len(hist) >= 50:
            fig.add_trace(go.Scatter(
                x=hist.index, y=hist["Close"].rolling(50).mean(),
                mode="lines", name="50 DMA",
                line=dict(color="#FF9800", dash="dash"),
            ), row=1, col=1)
        if len(hist) >= 200:
            fig.add_trace(go.Scatter(
                x=hist.index, y=hist["Close"].rolling(200).mean(),
                mode="lines", name="200 DMA",
                line=dict(color="#F44336", dash="dot"),
            ), row=1, col=1)

        fig.add_trace(go.Bar(
            x=hist.index, y=hist["Volume"],
            name="Volume", marker_color="#90CAF9",
        ), row=2, col=1)

        fig.update_layout(height=600, showlegend=True)
        st.plotly_chart(fig, use_container_width=True)

    # Quarterly Financials
    if quarterly is not None and not quarterly.empty:
        st.markdown("#### Quarterly Performance")

        # Revenue & Net Income
        fig = make_subplots(rows=1, cols=2,
                           subplot_titles=("Revenue (Quarterly)", "Net Income (Quarterly)"))

        if "Total Revenue" in quarterly.columns:
            rev_vals = quarterly["Total Revenue"].dropna()
            fig.add_trace(go.Bar(
                x=[str(d)[:10] for d in rev_vals.index],
                y=rev_vals.values,
                name="Revenue",
                marker_color="#4CAF50",
            ), row=1, col=1)

        if "Net Income" in quarterly.columns:
            ni_vals = quarterly["Net Income"].dropna()
            colors = ["#4CAF50" if v >= 0 else "#F44336" for v in ni_vals.values]
            fig.add_trace(go.Bar(
                x=[str(d)[:10] for d in ni_vals.index],
                y=ni_vals.values,
                name="Net Income",
                marker_color=colors,
            ), row=1, col=2)

        fig.update_layout(height=400, showlegend=False)
        st.plotly_chart(fig, use_container_width=True)

        # Margin Trends
        if "Total Revenue" in quarterly.columns and "Gross Profit" in quarterly.columns:
            margin_df = pd.DataFrame(index=quarterly.index)
            margin_df["Gross Margin"] = (
                quarterly["Gross Profit"] / quarterly["Total Revenue"] * 100
            )
            if "Operating Income" in quarterly.columns:
                margin_df["Op Margin"] = (
                    quarterly["Operating Income"] / quarterly["Total Revenue"] * 100
                )
            if "Net Income" in quarterly.columns:
                margin_df["Net Margin"] = (
                    quarterly["Net Income"] / quarterly["Total Revenue"] * 100
                )

            margin_df = margin_df.dropna(how="all")
            if not margin_df.empty:
                fig = go.Figure()
                for col in margin_df.columns:
                    fig.add_trace(go.Scatter(
                        x=[str(d)[:10] for d in margin_df.index],
                        y=margin_df[col],
                        mode="lines+markers", name=col,
                    ))
                fig.update_layout(
                    title="Margin Trends (%)",
                    height=400,
                    yaxis_title="Margin (%)",
                )
                st.plotly_chart(fig, use_container_width=True)

    # Balance Sheet
    if balance is not None and not balance.empty:
        st.markdown("#### Balance Sheet Evolution")
        key_bs = {}
        for col_name in balance.columns:
            if "total asset" in col_name.lower():
                key_bs["Total Assets"] = balance[col_name]
            elif "total liab" in col_name.lower():
                key_bs["Total Liabilities"] = balance[col_name]
            elif "stockholder" in col_name.lower() and "equity" in col_name.lower():
                key_bs["Equity"] = balance[col_name]
            elif "cash" in col_name.lower() and "equiv" in col_name.lower():
                key_bs["Cash"] = balance[col_name]
            elif "total debt" in col_name.lower() or col_name == "Total Debt":
                key_bs["Total Debt"] = balance[col_name]

        if key_bs:
            bs_plot = pd.DataFrame(key_bs)
            fig = go.Figure()
            for col in bs_plot.columns:
                fig.add_trace(go.Scatter(
                    x=[str(d)[:10] for d in bs_plot.index],
                    y=bs_plot[col],
                    mode="lines+markers", name=col,
                ))
            fig.update_layout(title="Balance Sheet Trends", height=400, yaxis_title="USD")
            st.plotly_chart(fig, use_container_width=True)

    # Cash Flow
    if cashflow is not None and not cashflow.empty:
        st.markdown("#### Cash Flow Analysis")
        key_cf = {}
        for col_name in cashflow.columns:
            if "operating" in col_name.lower() and "cash" in col_name.lower():
                key_cf["Operating CF"] = cashflow[col_name]
            elif "free cash" in col_name.lower():
                key_cf["Free CF"] = cashflow[col_name]
            elif "capital exp" in col_name.lower():
                key_cf["CapEx"] = cashflow[col_name]

        if key_cf:
            cf_plot = pd.DataFrame(key_cf)
            fig = go.Figure()
            for col in cf_plot.columns:
                fig.add_trace(go.Bar(
                    x=[str(d)[:10] for d in cf_plot.index],
                    y=cf_plot[col],
                    name=col,
                ))
            fig.update_layout(
                title="Cash Flow Trends",
                barmode="group", height=400, yaxis_title="USD",
            )
            st.plotly_chart(fig, use_container_width=True)

    # --- Tab 2: Valuation & Scenario Analysis ---
    st.markdown("### Valuation & Scenario Analysis")

    # Current multiples
    st.markdown("#### Current Valuation Multiples")
    vc1, vc2, vc3, vc4, vc5, vc6 = st.columns(6)
    vc1.metric("P/E", f"{stock['pe_ratio']:.1f}" if stock["pe_ratio"] else "N/A")
    vc2.metric("Fwd P/E", f"{stock['forward_pe']:.1f}" if stock["forward_pe"] else "N/A")
    vc3.metric("P/S", f"{stock['ps_ratio']:.1f}" if stock["ps_ratio"] else "N/A")
    vc4.metric("P/B", f"{stock['pb_ratio']:.1f}" if stock["pb_ratio"] else "N/A")
    vc5.metric("EV/Rev", f"{stock['ev_revenue']:.1f}" if stock["ev_revenue"] else "N/A")
    vc6.metric("EV/EBITDA", f"{stock['ev_ebitda']:.1f}" if stock["ev_ebitda"] else "N/A")

    # Scenario Analysis
    st.markdown("#### Scenario-Based Price Targets")

    scenario_df = pd.DataFrame({
        "Scenario": ["Bull", "Base", "Bear"],
        "Probability": [f"{scenarios['bull']['prob']}%",
                       f"{scenarios['base']['prob']}%",
                       f"{scenarios['bear']['prob']}%"],
        "Target Price": [f"${scenarios['bull']['target']:.2f}",
                        f"${scenarios['base']['target']:.2f}",
                        f"${scenarios['bear']['target']:.2f}"],
        "Upside/Downside": [f"{scenarios['bull']['upside']:.0f}%",
                           f"{scenarios['base']['upside']:.0f}%",
                           f"{scenarios['bear']['upside']:.0f}%"],
        "Rationale": [scenarios["bull"]["rationale"],
                     scenarios["base"]["rationale"],
                     scenarios["bear"]["rationale"]],
    })
    st.table(scenario_df)

    # Visual scenario
    fig = go.Figure()
    current = stock["current_price"] or 0
    targets = [scenarios["bear"]["target"], scenarios["base"]["target"], scenarios["bull"]["target"]]
    colors = ["#F44336", "#FF9800", "#4CAF50"]
    names = ["Bear", "Base", "Bull"]

    fig.add_trace(go.Bar(
        x=names, y=targets,
        marker_color=colors,
        text=[f"${t:.2f}" for t in targets],
        textposition="auto",
    ))
    fig.add_hline(y=current, line_dash="dash", line_color="white",
                  annotation_text=f"Current: ${current:.2f}")
    fig.update_layout(title="Price Target Scenarios", height=400, yaxis_title="Price ($)")
    st.plotly_chart(fig, use_container_width=True)

    # --- Key Metrics Table ---
    st.markdown("### Comprehensive Metrics Table")

    metrics_data = {
        "Market Performance": {
            "Current Price": f"${stock['current_price']:.2f}" if stock["current_price"] else "N/A",
            "52W High": f"${stock['fifty_two_week_high']:.2f}" if stock["fifty_two_week_high"] else "N/A",
            "52W Low": f"${stock['fifty_two_week_low']:.2f}" if stock["fifty_two_week_low"] else "N/A",
            "% from 52W High": f"{stock['pct_from_52w_high']:.1f}%",
            "Beta": f"{stock['beta']:.2f}" if stock["beta"] else "N/A",
            "Avg Volume": f"{stock['avg_volume']:,.0f}" if stock["avg_volume"] else "N/A",
        },
        "Income Statement": {
            "Revenue (TTM)": fmt(stock["revenue"]),
            "Gross Profit": fmt(stock["gross_profit"]),
            "EBITDA": fmt(stock["ebitda"]),
            "Net Income": fmt(stock["net_income"]),
            "EPS (TTM)": f"${stock['eps_ttm']:.2f}" if stock["eps_ttm"] else "N/A",
        },
        "Growth": {
            "Revenue Growth (YoY)": f"{stock['revenue_growth']*100:.1f}%" if stock["revenue_growth"] else "N/A",
            "Earnings Growth": f"{stock['earnings_growth']*100:.1f}%" if stock["earnings_growth"] else "N/A",
        },
        "Profitability": {
            "Gross Margin": f"{stock['gross_margin']*100:.1f}%" if stock["gross_margin"] else "N/A",
            "Operating Margin": f"{stock['operating_margin']*100:.1f}%" if stock["operating_margin"] else "N/A",
            "Net Margin": f"{stock['net_margin']*100:.1f}%" if stock["net_margin"] else "N/A",
            "EBITDA Margin": f"{stock['ebitda_margin']*100:.1f}%" if stock["ebitda_margin"] else "N/A",
        },
        "Returns": {
            "ROE": f"{stock['roe']*100:.1f}%" if stock["roe"] else "N/A",
            "ROA": f"{stock['roa']*100:.1f}%" if stock["roa"] else "N/A",
        },
        "Valuation": {
            "P/E": f"{stock['pe_ratio']:.1f}" if stock["pe_ratio"] else "N/A",
            "Forward P/E": f"{stock['forward_pe']:.1f}" if stock["forward_pe"] else "N/A",
            "P/B": f"{stock['pb_ratio']:.1f}" if stock["pb_ratio"] else "N/A",
            "P/S": f"{stock['ps_ratio']:.1f}" if stock["ps_ratio"] else "N/A",
            "EV/Revenue": f"{stock['ev_revenue']:.1f}" if stock["ev_revenue"] else "N/A",
            "EV/EBITDA": f"{stock['ev_ebitda']:.1f}" if stock["ev_ebitda"] else "N/A",
            "PEG Ratio": f"{stock['peg_ratio']:.2f}" if stock["peg_ratio"] else "N/A",
        },
        "Financial Strength": {
            "Current Ratio": f"{stock['current_ratio']:.2f}" if stock["current_ratio"] else "N/A",
            "Debt/Equity": f"{stock['debt_to_equity']:.0f}%" if stock["debt_to_equity"] else "N/A",
            "Total Cash": fmt(stock["total_cash"]),
            "Total Debt": fmt(stock["total_debt"]),
            "Free Cash Flow": fmt(stock["free_cash_flow"]),
        },
        "Ownership": {
            "Institutional": f"{stock['institutional_ownership']*100:.1f}%" if stock["institutional_ownership"] else "N/A",
            "Insider": f"{stock['insider_ownership']*100:.1f}%" if stock["insider_ownership"] else "N/A",
            "Analyst Target": f"${stock['target_mean_price']:.2f}" if stock["target_mean_price"] else "N/A",
            "Recommendation": stock["recommendation"],
        },
    }

    for category, metrics in metrics_data.items():
        with st.expander(f"**{category}**", expanded=True):
            cols = st.columns(min(len(metrics), 4))
            for i, (k, v) in enumerate(metrics.items()):
                cols[i % len(cols)].write(f"**{k}:** {v}")


def build_scenarios(stock):
    """Build bull/base/bear price scenarios."""
    price = stock.get("current_price") or 0
    target = stock.get("target_mean_price") or price
    rg = stock.get("revenue_growth") or 0

    if price == 0:
        return {
            "bull": {"target": 0, "upside": 0, "prob": 25, "rationale": "N/A"},
            "base": {"target": 0, "upside": 0, "prob": 50, "rationale": "N/A"},
            "bear": {"target": 0, "upside": 0, "prob": 25, "rationale": "N/A"},
        }

    # Bull: above analyst target, driven by growth acceleration
    bull_mult = 1.3 + min(0.5, max(0, rg))
    bull_target = max(target * 1.2, price * bull_mult)

    # Base: near analyst consensus
    base_target = max(target, price * (1 + rg * 0.5)) if target > 0 else price * 1.15

    # Bear: downside scenario
    bear_target = price * max(0.5, 1 - abs(stock.get("beta", 1) or 1) * 0.15)

    return {
        "bull": {
            "target": round(bull_target, 2),
            "upside": round((bull_target / price - 1) * 100, 1),
            "prob": 25,
            "rationale": "Revenue growth accelerates, margin expansion, multiple re-rating upward",
        },
        "base": {
            "target": round(base_target, 2),
            "upside": round((base_target / price - 1) * 100, 1),
            "prob": 50,
            "rationale": "Continued execution at current trajectory, in line with analyst consensus",
        },
        "bear": {
            "target": round(bear_target, 2),
            "upside": round((bear_target / price - 1) * 100, 1),
            "prob": 25,
            "rationale": "Growth deceleration, macro headwinds, competitive pressure on margins",
        },
    }


def fmt(val):
    if not val:
        return "N/A"
    if abs(val) >= 1e12:
        return f"${val/1e12:.1f}T"
    if abs(val) >= 1e9:
        return f"${val/1e9:.1f}B"
    if abs(val) >= 1e6:
        return f"${val/1e6:.0f}M"
    return f"${val:,.0f}"
