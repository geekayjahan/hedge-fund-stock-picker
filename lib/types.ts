// Shapes of rules.json and runs/YYYY-MM-DD.json as the pages read them (docs/app-spec.json rules_schema, run_file_schema).
export type AsOfKind = 'period_end' | 'quote_date' | 'published' | 'retrieved';
export interface Citation { source_url?: string | null; source_urls?: string[]; as_of?: string; as_of_kind?: AsOfKind; note?: string }
export interface Figure extends Citation {
  value: number | null; unit?: string; state?: 'ok' | 'data_missing'; source?: string; name?: string; formula?: string;
  form?: string | null; filed?: string | null; concept?: string; reason?: string; note?: string; values_seen?: number[];
  inputs?: Record<string, Figure>;
}
export type RuleStateName = 'pass' | 'fail' | 'not_checked' | 'data_missing';
export interface RuleState { state: RuleStateName; value?: Figure | { value: number; unit?: string; note?: string } | null; reason?: string; query?: string; source?: Citation | null; per_year?: { fy: number; value: number | null; state: string }[]; branches?: { text?: string; result: string; reason?: string }[] }
export interface Cut { ticker: string; rule_id: string; reason: string; source?: Citation; mean_score?: number }
export interface Criterion { name: string; score: number; sentence: string; source?: Citation | null }
export interface Scores { criteria: Criterion[]; mean: number; rank: number }
export interface Step {
  step: 1 | 2 | 3 | 4; prompt: string; count_in: number; count_out: number; inputs?: unknown;
  survivors: string[]; cuts: Cut[]; rule_states?: Record<string, Record<string, RuleState>>;
  categories?: Record<string, { category: string; test_met: string; evidence?: Citation; notes?: string }>;
  scores?: Record<string, Scores>; tie_break?: string;
}
export interface Claim extends Citation { text: string; window?: '0-12m' | '1-3y' | '3y+' }
export interface FinancialYear {
  fy: number; period_end: string; filed: string; filing_url: string;
  revenue: Figure; gross_margin: Figure; operating_margin: Figure; net_margin: Figure;
}
export interface Pick {
  ticker: string; name: string; rank: number; category: string; scores: Scores;
  thesis: { text: string; sources: Citation[] };
  price: Figure; market_cap: Figure; range_52w: { low: Figure; high: Figure }; beta: Figure;
  ratios: Record<string, Figure>; financials: FinancialYear[]; risks: Claim[]; catalysts: Claim[];
}
export interface UniverseEntry { ticker: string; name: string; cik: string; exchange: string; sic: string; found_by?: Citation & { query?: string } }
export interface Run { run_date: string; status: string; generated_by: string; universe: UniverseEntry[]; steps: Step[]; picks: Pick[] }
export interface Rule {
  id: string; step: 1 | 2 | 3; block: string; category: string; text: string; plain: string;
  kind: 'threshold' | 'judgement'; data_needed: string; or_branches?: { text: string; data_needed: string }[]; folds?: string[];
}
