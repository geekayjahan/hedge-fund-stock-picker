"""
Hedge Fund Stock Picker — Institutional-Grade Analysis Pipeline
A 4-step pipeline that discovers, screens, validates, and deeply analyzes
transformational growth stocks using live financial data.

Run with: streamlit run app.py
"""

import streamlit as st

st.set_page_config(
    page_title="Hedge Fund Stock Picker",
    page_icon="📊",
    layout="wide",
    initial_sidebar_state="expanded",
)

# Custom CSS
st.markdown("""
<style>
    .stApp {
        max-width: 1400px;
        margin: 0 auto;
    }
    .main .block-container {
        padding-top: 2rem;
        padding-bottom: 2rem;
    }
    h1 { color: #1976D2; }
    h2 { color: #455A64; }
    .stMetric {
        background-color: #f8f9fa;
        padding: 10px;
        border-radius: 8px;
    }
    div[data-testid="stSidebar"] {
        background-color: #fafafa;
    }
    .step-active {
        color: #1976D2;
        font-weight: bold;
    }
    .step-complete {
        color: #4CAF50;
    }
    .step-pending {
        color: #9E9E9E;
    }
</style>
""", unsafe_allow_html=True)

# Import pages
import pages_discovery
import pages_narrative
import pages_due_diligence
import pages_institutional


def main():
    # --- Sidebar ---
    with st.sidebar:
        st.title("Hedge Fund Stock Picker")
        st.markdown("**Institutional-Grade Analysis Pipeline**")

        st.divider()

        # Pipeline Progress
        st.markdown("### Pipeline Progress")
        pipeline_step = st.session_state.get("pipeline_step", 0)

        steps = [
            ("1. Discovery & Screening", 1),
            ("2. Narrative & Momentum", 2),
            ("3. Due Diligence", 3),
            ("4. Institutional Dashboard", 4),
        ]

        for label, step_num in steps:
            if pipeline_step >= step_num:
                st.markdown(f"✅ {label}")
            elif pipeline_step == step_num - 1:
                st.markdown(f"🔵 **{label}** ← Current")
            else:
                st.markdown(f"⬜ {label}")

        st.divider()

        # Navigation
        st.markdown("### Navigate To")
        page = st.radio(
            "Select Step",
            [
                "Overview",
                "Step 1: Discovery & Screening",
                "Step 2: Narrative & Momentum",
                "Step 3: Due Diligence",
                "Step 4: Institutional Dashboard",
            ],
            label_visibility="collapsed",
        )

        st.divider()

        # Session info
        if "selected_tickers" in st.session_state:
            st.markdown(f"**Candidates:** {len(st.session_state['selected_tickers'])}")
        if "final_tickers" in st.session_state:
            st.markdown(f"**Final List:** {len(st.session_state['final_tickers'])}")

        st.divider()
        st.markdown("---")
        st.caption("Data: yfinance + SEC EDGAR (free APIs)")
        st.caption("No API keys required")

    # --- Main Content ---
    if page == "Overview":
        render_overview()
    elif page == "Step 1: Discovery & Screening":
        pages_discovery.render()
    elif page == "Step 2: Narrative & Momentum":
        pages_narrative.render()
    elif page == "Step 3: Due Diligence":
        pages_due_diligence.render()
    elif page == "Step 4: Institutional Dashboard":
        pages_institutional.render()


def render_overview():
    st.title("Hedge Fund Stock Picker")
    st.markdown("### Institutional-Grade Transformational Growth Analysis Pipeline")

    st.markdown("""
    This tool implements a **4-step institutional analysis pipeline** to discover and validate
    transformational growth stocks — the kind of companies that could deliver 10x+ returns
    over 5-10 years through revolutionary technology adoption, market disruption, or secular
    trend acceleration.
    """)

    st.divider()

    # Pipeline Overview
    col1, col2, col3, col4 = st.columns(4)

    with col1:
        st.markdown("#### Step 1")
        st.markdown("**Discovery & Screening**")
        st.markdown("""
        - 100+ tickers across 8 themes
        - Quantitative filters (growth, value, biotech, AI)
        - SEC filing cross-validation
        - Liquidity & anti-hype filters
        - Outputs 30-35 candidates
        """)

    with col2:
        st.markdown("#### Step 2")
        st.markdown("**Narrative & Momentum**")
        st.markdown("""
        - Insider trading analysis (Form 4)
        - Institutional flow tracking (13F)
        - Earnings quality assessment
        - Red flag identification
        - Anti-hype validation
        """)

    with col3:
        st.markdown("#### Step 3")
        st.markdown("**Due Diligence**")
        st.markdown("""
        - Multi-year financial analysis
        - Competitive moat scoring
        - Management credibility
        - Risk-adjusted assessment
        - 6-dimension scoring (1-10)
        """)

    with col4:
        st.markdown("#### Step 4")
        st.markdown("**Institutional Dashboard**")
        st.markdown("""
        - 5-year financial trends
        - Bull/Base/Bear scenarios
        - Quarterly performance
        - Balance sheet evolution
        - Cash flow analysis
        """)

    st.divider()

    # Themes covered
    st.markdown("### Investment Themes Covered")
    themes = {
        "AI Infrastructure & Applications": "Beyond obvious players — picks-and-shovels companies building AI infrastructure",
        "Energy Transition": "Battery tech, grid modernization, energy storage driving the clean energy revolution",
        "Healthcare Innovation": "Precision medicine, digital health, medical devices transforming patient care",
        "Industrial Automation": "Robotics, IoT, smart manufacturing reshaping industrial processes",
        "Cybersecurity": "Next-gen security for the AI/cloud era protecting critical infrastructure",
        "Space & Defense": "Commercial space, defense modernization, satellite communications",
        "Financial Technology": "Payments, lending, crypto infrastructure disrupting traditional finance",
        "Next-Gen Tech Platforms": "Quantum computing, advanced materials, brain-computer interfaces",
    }

    cols = st.columns(2)
    for i, (theme, desc) in enumerate(themes.items()):
        with cols[i % 2]:
            st.markdown(f"**{theme}**")
            st.caption(desc)

    st.divider()

    # Data Sources
    st.markdown("### Data Sources")
    st.markdown("""
    | Source | Data | Cost |
    |--------|------|------|
    | **yfinance** | Real-time prices, fundamentals, financials, ownership | Free |
    | **SEC EDGAR** | 10-K, 10-Q, 8-K filings, Form 4 insider trades | Free |
    """)

    st.info("**Get started:** Use the sidebar to navigate to **Step 1: Discovery & Screening**")


if __name__ == "__main__":
    main()
