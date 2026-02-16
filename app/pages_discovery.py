"""
Step 1: Stock Discovery & Screening Dashboard
Implements prompts 1a and 1b from the logic document.
"""

import streamlit as st
import pandas as pd
import plotly.express as px
import plotly.graph_objects as go
from data_fetcher import (
    SECTOR_THEMES, get_universe, fetch_multiple_stocks,
    stocks_to_dataframe, screen_value, screen_growth, screen_biotech,
    screen_ai_enhanced, apply_liquidity_filters, compute_scores,
)


def format_market_cap(val):
    if val >= 1e12:
        return f"${val/1e12:.1f}T"
    if val >= 1e9:
        return f"${val/1e9:.1f}B"
    if val >= 1e6:
        return f"${val/1e6:.0f}M"
    return f"${val:,.0f}"


def format_pct(val):
    if pd.isna(val) or val == 0:
        return "N/A"
    return f"{val*100:.1f}%"


def render():
    st.header("Step 1: Stock Discovery & Multi-Sector Screening")
    st.markdown("""
    **Objective:** Discover transformational growth candidates — the "next NVIDIA" — across 8
    investment themes, then apply rigorous quantitative screening filters.
    """)

    # --- Theme Selection ---
    st.subheader("Investment Themes")
    themes = list(SECTOR_THEMES.keys())
    selected_themes = st.multiselect(
        "Select themes to screen",
        themes,
        default=themes,
    )

    # --- Screening Filters ---
    st.subheader("Screening Filters")
    col1, col2, col3 = st.columns(3)
    with col1:
        min_mcap = st.selectbox("Min Market Cap", [
            ("$200M", 200e6), ("$500M", 500e6), ("$1B", 1e9), ("$2B", 2e9),
        ], format_func=lambda x: x[0], index=0)
        screen_type = st.selectbox("Screen Type", [
            "All Candidates", "Value Stocks", "Growth Stocks",
            "Biotech/Pharma", "AI-Enhanced",
        ])
    with col2:
        max_mcap = st.selectbox("Max Market Cap", [
            ("$2B", 2e9), ("$10B", 10e9), ("$20B", 20e9),
            ("$50B", 50e9), ("No Limit", 1e15),
        ], format_func=lambda x: x[0], index=4)
        min_rev_growth = st.slider(
            "Min Revenue Growth (YoY %)", 0, 100, 10, step=5,
        )
    with col3:
        min_gross_margin = st.slider(
            "Min Gross Margin (%)", 0, 100, 20, step=5,
        )
        require_profitable = st.checkbox("Require Positive Net Income", value=False)

    # --- Build ticker universe ---
    tickers = set()
    for theme in selected_themes:
        tickers.update(SECTOR_THEMES.get(theme, []))
    tickers = sorted(list(tickers))

    st.info(f"Universe: **{len(tickers)}** tickers across **{len(selected_themes)}** themes")

    # --- Fetch Data ---
    if st.button("Run Discovery Screen", type="primary", use_container_width=True):
        progress = st.progress(0, text="Starting scan...")
        stocks = fetch_multiple_stocks(tickers, progress_callback=progress.progress)
        progress.progress(1.0, text="Scan complete!")

        if not stocks:
            st.error("No data returned. Check your internet connection.")
            return

        df = stocks_to_dataframe(stocks)
        st.session_state["discovery_stocks"] = stocks
        st.session_state["discovery_df"] = df

    # --- Display Results ---
    if "discovery_df" not in st.session_state:
        st.markdown("*Click 'Run Discovery Screen' to fetch live data and begin analysis.*")
        return

    df = st.session_state["discovery_df"].copy()

    # Apply filters
    df = df[df["market_cap"] >= min_mcap[1]]
    df = df[df["market_cap"] <= max_mcap[1]]
    df = df[df["revenue_growth"] >= min_rev_growth / 100]
    df = df[df["gross_margin"] >= min_gross_margin / 100]
    if require_profitable:
        df = df[df["net_income"] > 0]

    # Apply screen type
    if screen_type == "Value Stocks":
        df = screen_value(df)
    elif screen_type == "Growth Stocks":
        df = screen_growth(df)
    elif screen_type == "Biotech/Pharma":
        df = screen_biotech(df)
    elif screen_type == "AI-Enhanced":
        df = screen_ai_enhanced(df)

    df = apply_liquidity_filters(df)
    df = compute_scores(df)

    if df.empty:
        st.warning("No stocks match the current filters. Try relaxing your criteria.")
        return

    st.session_state["screened_df"] = df

    # --- Summary Stats ---
    st.subheader(f"Screening Results: {len(df)} Candidates")

    m1, m2, m3, m4 = st.columns(4)
    m1.metric("Total Candidates", len(df))
    m2.metric("Avg Revenue Growth", format_pct(df["revenue_growth"].mean()))
    m3.metric("Avg Gross Margin", format_pct(df["gross_margin"].mean()))
    m4.metric("Median Market Cap", format_market_cap(df["market_cap"].median()))

    # --- Sector Breakdown Chart ---
    col_chart1, col_chart2 = st.columns(2)
    with col_chart1:
        theme_counts = df["themes"].str.split(", ").explode().value_counts()
        fig = px.bar(
            x=theme_counts.values, y=theme_counts.index,
            orientation="h",
            title="Candidates by Theme",
            labels={"x": "Count", "y": "Theme"},
            color=theme_counts.values,
            color_continuous_scale="Viridis",
        )
        fig.update_layout(showlegend=False, height=400, coloraxis_showscale=False)
        st.plotly_chart(fig, use_container_width=True)

    with col_chart2:
        cap_counts = df["cap_category"].value_counts()
        fig = px.pie(
            names=cap_counts.index, values=cap_counts.values,
            title="Market Cap Distribution",
            color_discrete_sequence=px.colors.qualitative.Set2,
        )
        fig.update_layout(height=400)
        st.plotly_chart(fig, use_container_width=True)

    # --- Scatter: Growth vs Valuation ---
    fig = px.scatter(
        df, x="revenue_growth", y="pe_ratio",
        size="market_cap", color="cap_category",
        hover_name="name", hover_data=["ticker", "gross_margin", "composite_score"],
        title="Growth vs Valuation (bubble size = market cap)",
        labels={
            "revenue_growth": "Revenue Growth (YoY)",
            "pe_ratio": "P/E Ratio",
        },
        color_discrete_sequence=px.colors.qualitative.Bold,
    )
    fig.update_layout(height=500)
    st.plotly_chart(fig, use_container_width=True)

    # --- Main Table ---
    st.subheader("Candidate Table")

    display_cols = [
        "ticker", "name", "cap_category", "themes", "market_cap",
        "current_price", "revenue_growth", "gross_margin", "operating_margin",
        "pe_ratio", "ps_ratio", "ev_revenue", "roe",
        "institutional_ownership", "composite_score",
    ]
    display_df = df[display_cols].sort_values("composite_score", ascending=False)

    # Format for display
    fmt_df = display_df.copy()
    fmt_df["market_cap"] = fmt_df["market_cap"].apply(format_market_cap)
    fmt_df["current_price"] = fmt_df["current_price"].apply(lambda x: f"${x:.2f}" if x else "N/A")
    for col in ["revenue_growth", "gross_margin", "operating_margin", "institutional_ownership"]:
        fmt_df[col] = fmt_df[col].apply(format_pct)
    for col in ["pe_ratio", "ps_ratio", "ev_revenue", "roe"]:
        fmt_df[col] = fmt_df[col].apply(lambda x: f"{x:.1f}" if x and x != 0 else "N/A")

    fmt_df.columns = [
        "Ticker", "Company", "Cap", "Themes", "Market Cap",
        "Price", "Rev Growth", "Gross Margin", "Op Margin",
        "P/E", "P/S", "EV/Rev", "ROE",
        "Inst. Own", "Score",
    ]

    st.dataframe(
        fmt_df,
        use_container_width=True,
        height=min(len(fmt_df) * 40 + 40, 600),
    )

    # --- Select stocks for next step ---
    st.subheader("Select Candidates for Deep Analysis")
    top_n = st.slider("Number of top candidates to advance", 5, min(30, len(df)), min(15, len(df)))
    top_tickers = display_df.head(top_n)["ticker"].tolist()

    st.write(f"**Advancing {len(top_tickers)} stocks:** {', '.join(top_tickers)}")
    st.session_state["selected_tickers"] = top_tickers
    st.session_state["pipeline_step"] = max(st.session_state.get("pipeline_step", 1), 1)

    st.success("Step 1 complete. Navigate to **Step 2: Narrative & Momentum** to continue the pipeline.")
