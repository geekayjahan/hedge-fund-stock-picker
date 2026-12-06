# Loop learnings

Read this at the next cycle's Gate 0. Newest cycle first.

## Cycle 1 (5 to 6 December 2026)

Result: round 1 scored 29 of 39 and round 2 scored 32 of 39. CHECKS blob f1722649 held for the whole cycle.

### Checks that were wrong or read two ways
- E5 and E27 passed in round 1 and failed in round 2 on the same text. The round 2 judge read them more strictly. The fixes did not cause E5, and caused only part of E27. GK kept the fixes. Next cycle: give each judge the previous round's reading of a check whose text did not change, or make the check's wording exact.
- E27 says "every price" but does not say whether 52-week figures and reference prices count. Make that explicit.
- E10 and E18 can never be shown with this rules.json and a single run. Add a fixture run, or mark them as needing one.
- E11 needed a spec rule for which failed rule a cut cites. Spec v1.5 now cites the exclusion rules first.

### Fixes that changed outcomes
- E7: one revenue tag per company changed SEZL from a pick to a Step 1 cut on the Rule of 40. There are now 11 picks.
- WR2: 471 reason strings were rewritten by hand in the run file, not by a new run. The next run must produce this wording itself, through the rule in run-picks.md.

### Reverted fixes
- None.

### UNCOVERED finds (candidate checks for the next cycle)
- Step 2 screens nothing: 3 of its 5 rules are data missing for every stock, but the funnel shows it as a gate.
- Judgement passes reuse unrelated queries. HOOD and ADMA pass hype rules while their own pages cite meme activity, a short-seller report and a fraud inquiry.
- The AI-enhanced category is never assigned: "AI share not disclosed" for all 21 stocks that aren't Biotech/Pharma.
- 10 of 12 (now 9 of 11) picks are Biotech/Pharma because the SIC test runs first.
- HOOD survives the Growth cap because its two market-cap pages disagree by more than 0.5%.
- Margin charts are empty for several picks (LLY and ZTS have no operating margin; HOOD has no gross or operating margin). Average daily volume is missing on all pick pages.
- Catalysts are noun phrases, not sentences. Raw field text such as "Test met: none met" appears on step pages. Title-casing breaks company names (Tg Therapeutics, Ionq).
- Weak narrative sources (stocktwits.com and similar) are cited for theses and risks.
- The split-flap board cuts company names short (UNITED, PTC).
- MDLN 1b-PTR-HISTORY shows fail when one OR branch is data missing.
- The CSP keeps 'unsafe-inline'. Link schemes are not limited to http and https (React blocks javascript: links today).

### Loop cost
- Builder session: about 33 USD by the end of S2, plus fix round 1.
- Judge round 1: 2.91 USD, 16 minutes. Judge round 2: 2.94 USD, 14 minutes.
