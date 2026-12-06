// SEC EDGAR helpers for the run-picks command (spec §3 Fundamentals and filings, Data reliability; T1).
// Every request sends SEC_USER_AGENT from .env and goes through one limiter (< 10 req/s).
// Any error or absent field returns state "data_missing"; nothing is guessed.
//
// CLI (from ):
//   node scripts/edgar.mjs lookup AAPL
//   node scripts/edgar.mjs profile AAPL [--before YYYY-MM-DD]      submissions: first filing, latest 10-K/10-Q, SPAC/IPO evidence
//   node scripts/edgar.mjs financials AAPL [--before YYYY-MM-DD]   five FY revenue + margins, TTM inputs, balance sheet, all cited
//   node scripts/edgar.mjs form4 AAPL [--since YYYY-MM-DD] [--parse N]
//   node scripts/edgar.mjs ownership AAPL [--since YYYY-MM-DD]     SC 13D/13G filings about the issuer
//   node scripts/edgar.mjs fact AAPL us-gaap:Revenues [--before YYYY-MM-DD]

import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const APP_ROOT = new URL('../', import.meta.url);
const MIN_INTERVAL_MS = 125; // 8 req/s, under SEC's 10 req/s
const DAY = 86400000;

// ---------- env ----------
let UA;
function userAgent() {
  if (UA) return UA;
  UA = process.env.SEC_USER_AGENT;
  const envFile = new URL('.env', APP_ROOT);
  if (!UA && existsSync(envFile)) {
    for (const line of readFileSync(envFile, 'utf8').split('\n')) {
      const m = line.match(/^\s*SEC_USER_AGENT\s*=\s*(.*)\s*$/);
      if (m) UA = m[1].replace(/^['"]|['"]$/g, '');
    }
  }
  if (!UA) throw new Error('SEC_USER_AGENT is not set in .env');
  return UA;
}

// ---------- limiter + fetch ----------
let chain = Promise.resolve();
let last = 0;
let requestCount = 0;
function slot() {
  const p = chain.then(async () => {
    const wait = last + MIN_INTERVAL_MS - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    last = Date.now();
  });
  chain = p.catch(() => {});
  return p;
}
export const stats = () => ({ requests: requestCount, min_interval_ms: MIN_INTERVAL_MS });

const cache = new Map();
/** GET a sec.gov URL. Returns { ok, status, data } or { ok:false, error }. Never throws, never logs headers. */
export async function secGet(url, { as = 'json' } = {}) {
  if (!/^https:\/\/(data|www)\.sec\.gov\//.test(url)) return { ok: false, error: `not a sec.gov url: ${url}` };
  if (cache.has(url)) return cache.get(url);
  let res;
  for (let attempt = 0; attempt < 3; attempt++) {
    await slot();
    requestCount++;
    try {
      res = await fetch(url, { headers: { 'User-Agent': userAgent(), Accept: as === 'json' ? 'application/json' : '*/*' } });
    } catch (e) {
      res = { ok: false, status: 0, _err: e.message };
    }
    if (res.status !== 429 && res.status < 500 && res.status !== 0) break;
    await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
  }
  let out;
  if (!res.ok) out = { ok: false, status: res.status, error: res._err || `HTTP ${res.status}` };
  else {
    try { out = { ok: true, status: res.status, data: as === 'json' ? await res.json() : await res.text() }; }
    catch (e) { out = { ok: false, status: res.status, error: `parse: ${e.message}` }; }
  }
  cache.set(url, out);
  return out;
}

// ---------- ids + urls ----------
export const pad10 = (cik) => String(cik).replace(/\D/g, '').padStart(10, '0');
export const filingIndexUrl = (cik, accn) =>
  `https://www.sec.gov/Archives/edgar/data/${Number(cik)}/${accn.replace(/-/g, '')}/${accn}-index.htm`;
export const filingDocUrl = (cik, accn, doc) =>
  `https://www.sec.gov/Archives/edgar/data/${Number(cik)}/${accn.replace(/-/g, '')}/${doc}`;
const missing = (reason, extra = {}) => ({ value: null, state: 'data_missing', reason, ...extra });

/** Ticker -> { cik, name, ticker, exchange } from www.sec.gov/files/company_tickers_exchange.json. */
export async function lookupTicker(ticker) {
  const r = await secGet('https://www.sec.gov/files/company_tickers_exchange.json');
  if (!r.ok) return missing(`ticker list: ${r.error}`);
  const { fields, data } = r.data;
  const t = ticker.toUpperCase().replace('.', '-');
  const row = data.find((d) => String(d[fields.indexOf('ticker')]).toUpperCase() === t);
  if (!row) return missing(`ticker ${ticker} not in SEC ticker list`);
  const o = Object.fromEntries(fields.map((f, i) => [f, row[i]]));
  return {
    state: 'ok', cik: pad10(o.cik), name: o.name, ticker: o.ticker, exchange: o.exchange,
    us_exchange: ['NYSE', 'Nasdaq', 'NYSE American', 'NYSE Arca', 'CBOE', 'Cboe BZX'].includes(o.exchange),
    source_url: 'https://www.sec.gov/files/company_tickers_exchange.json',
  };
}

// ---------- submissions ----------
export async function submissions(cik) {
  const url = `https://data.sec.gov/submissions/CIK${pad10(cik)}.json`;
  const r = await secGet(url);
  if (!r.ok) return missing(`submissions: ${r.error}`, { source_url: url });
  const s = r.data;
  const rows = toRows(s.filings.recent);
  for (const f of s.filings.files || []) {
    const extra = await secGet(`https://data.sec.gov/submissions/${f.name}`);
    if (extra.ok) rows.push(...toRows(extra.data));
  }
  rows.sort((a, b) => a.filingDate.localeCompare(b.filingDate));
  return { state: 'ok', source_url: url, cik: pad10(cik), name: s.name, sic: s.sic, sicDescription: s.sicDescription,
    exchanges: s.exchanges, tickers: s.tickers, formerNames: s.formerNames || [], filings: rows };
}
function toRows(t) {
  return t.accessionNumber.map((accn, i) => ({
    accn, form: t.form[i], filingDate: t.filingDate[i], reportDate: t.reportDate[i], primaryDocument: t.primaryDocument[i],
    items: t.items?.[i] || '',
  }));
}

/** Latest filing of the given forms filed strictly before `before` (YYYY-MM-DD). */
export function latestFiling(subs, forms, before) {
  const hits = subs.filings.filter((f) => forms.includes(f.form) && (!before || f.filingDate < before));
  const f = hits.at(-1);
  if (!f) return missing(`no ${forms.join('/')} filed before ${before}`);
  return { state: 'ok', form: f.form, filed: f.filingDate, period_end: f.reportDate, accn: f.accn,
    source_url: filingDocUrl(subs.cik, f.accn, f.primaryDocument), index_url: filingIndexUrl(subs.cik, f.accn) };
}

const SPAC_FORMS = ['S-4', 'S-4/A', '425', 'DEFM14A', 'PREM14A', '8-K12B', '8-K12G3', 'SC TO-T'];
const IPO_FORMS = ['S-1', 'S-1/A', 'F-1', 'F-1/A', '424B4', '424B1', 'RW', '10-12B', '10-12G'];
/** Evidence for Universe eligibility and Exclude Recent Hype (1b-HYPE-IPO): first filing, first 10-K, IPO and SPAC signals. */
export async function profile(ticker, before) {
  const id = await lookupTicker(ticker);
  if (id.state !== 'ok') return id;
  const subs = await submissions(id.cik);
  if (subs.state !== 'ok') return { ...id, submissions: subs };
  const pre = subs.filings.filter((f) => !before || f.filingDate < before);
  const first = pre[0];
  const firstOf = (forms) => pre.find((f) => forms.includes(f.form));
  const tenK = firstOf(['10-K', '10-K405', '10-KSB']);
  const cite = (f) => f && { form: f.form, filed: f.filingDate, source_url: filingIndexUrl(id.cik, f.accn), as_of: f.filingDate, as_of_kind: 'published' };
  const spacHits = pre.filter((f) => SPAC_FORMS.includes(f.form)).map(cite);
  const ipoHits = pre.filter((f) => IPO_FORMS.includes(f.form)).map(cite);
  const ageDays = (d) => (d && before ? Math.floor((Date.parse(before) - Date.parse(d)) / DAY) : null);
  return {
    state: 'ok', ticker: id.ticker, name: subs.name, cik: id.cik, exchange: id.exchange, us_exchange: id.us_exchange,
    sic: subs.sic, sic_description: subs.sicDescription, former_names: subs.formerNames,
    submissions_url: subs.source_url,
    first_filing: cite(first) || missing('no filings'),
    first_10k: cite(tenK) || missing('no 10-K in submissions'),
    has_10k: Boolean(tenK),
    days_since_first_filing: ageDays(first?.filingDate),
    blank_check_history: subs.sic === '6770' || subs.formerNames.some((n) => /acquisition corp|capital corp|spac/i.test(n.name)),
    spac_signals: spacHits.slice(-5),
    last_spac_signal_days_ago: ageDays(spacHits.at(-1)?.filed),
    ipo_signals: ipoHits.slice(-5),
    first_424b4: cite(firstOf(['424B4', '424B1'])) || null,
    days_since_first_424b4: ageDays(firstOf(['424B4', '424B1'])?.filingDate),
    latest_10k: latestFiling(subs, ['10-K', '10-K/A'], before),
    latest_10q: latestFiling(subs, ['10-Q', '10-Q/A'], before),
    latest_statement_filing: latestFiling(subs, ['10-K', '10-Q', '10-K/A', '10-Q/A'], before),
    note: 'first_filing approximates first public data; a de-SPAC close shows as 8-K12B/S-4/425/DEFM14A near the merger. The run judges <12 months from these, citing the filing.',
  };
}

// ---------- companyfacts ----------
export async function companyFacts(cik) {
  const url = `https://data.sec.gov/api/xbrl/companyfacts/CIK${pad10(cik)}.json`;
  const r = await secGet(url);
  if (!r.ok) return missing(`companyfacts: ${r.error}`, { source_url: url });
  return { state: 'ok', source_url: url, cik: pad10(cik), facts: r.data.facts };
}

const days = (a, b) => (Date.parse(b) - Date.parse(a)) / DAY;
/** All rows of one concept ("us-gaap:Revenues") in one unit, filed before `before`. */
export function rows(cf, concept, unit, before) {
  const [tax, name] = concept.split(':');
  const units = cf.facts?.[tax]?.[name]?.units;
  if (!units) return [];
  const u = unit || Object.keys(units)[0];
  return (units[u] || []).filter((r) => !before || r.filed < before).map((r) => ({ ...r, concept, unit: u }));
}

function cited(cf, r, extra = {}) {
  return {
    value: r.val, unit: r.unit, state: 'ok', source: 'EDGAR', concept: r.concept, form: r.form, filed: r.filed,
    period_start: r.start || null, period_end: r.end, fy: Number(r.end.slice(0, 4)),
    source_url: filingIndexUrl(cf.cik, r.accn), facts_url: cf.source_url, as_of: r.end, as_of_kind: 'period_end', ...extra,
  };
}

/** Earliest-filed row per period (the filing that first reported it), merging concepts in preference order. */
function byPeriod(cf, concepts, unit, before, keep) {
  const map = new Map();
  for (const c of concepts) {
    const seen = new Map();
    for (const r of rows(cf, c, unit, before).filter(keep)) {
      const k = `${r.start || ''}|${r.end}`;
      if (!seen.has(k) || r.filed < seen.get(k).filed) seen.set(k, r);
    }
    for (const [k, r] of seen) if (!map.has(k)) map.set(k, r);
  }
  return [...map.values()].sort((a, b) => a.end.localeCompare(b.end));
}

const isFY = (r) => r.start && days(r.start, r.end) > 350 && days(r.start, r.end) < 380 && /^10-K/.test(r.form);
const isQ = (r) => r.start && days(r.start, r.end) > 80 && days(r.start, r.end) < 100 && /^10-[QK]/.test(r.form);
const isInstant = (r) => !r.start && /^10-[QK]/.test(r.form);

export const CONCEPTS = {
  revenue: ['us-gaap:RevenueFromContractWithCustomerExcludingAssessedTax', 'us-gaap:Revenues', 'us-gaap:SalesRevenueNet', 'us-gaap:RevenueFromContractWithCustomerIncludingAssessedTax'],
  cost_of_revenue: ['us-gaap:CostOfRevenue', 'us-gaap:CostOfGoodsAndServicesSold', 'us-gaap:CostOfGoodsSold'],
  gross_profit: ['us-gaap:GrossProfit'],
  operating_income: ['us-gaap:OperatingIncomeLoss'],
  net_income: ['us-gaap:NetIncomeLoss'],
  eps_diluted: ['us-gaap:EarningsPerShareDiluted'],
  operating_cash_flow: ['us-gaap:NetCashProvidedByUsedInOperatingActivities'],
  capex: ['us-gaap:PaymentsToAcquirePropertyPlantAndEquipment'],
  dna: ['us-gaap:DepreciationDepletionAndAmortization', 'us-gaap:DepreciationAndAmortization', 'us-gaap:DepreciationAmortizationAndAccretionNet', 'us-gaap:Depreciation'],
  pretax_income: ['us-gaap:IncomeLossFromContinuingOperationsBeforeIncomeTaxesExtraordinaryItemsNoncontrollingInterest', 'us-gaap:IncomeLossFromContinuingOperationsBeforeIncomeTaxesMinorityInterestAndIncomeLossFromEquityMethodInvestments'],
  income_tax: ['us-gaap:IncomeTaxExpenseBenefit'],
  cash: ['us-gaap:CashAndCashEquivalentsAtCarryingValue', 'us-gaap:CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalents'],
  equity: ['us-gaap:StockholdersEquity', 'us-gaap:StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest'],
  debt_lt_noncurrent: ['us-gaap:LongTermDebtNoncurrent'],
  debt_lt_current: ['us-gaap:LongTermDebtCurrent'],
  debt_lt_total: ['us-gaap:LongTermDebt'],
  debt_short: ['us-gaap:ShortTermBorrowings', 'us-gaap:DebtCurrent'],
  commercial_paper: ['us-gaap:CommercialPaper'],
  shares_outstanding: ['dei:EntityCommonStockSharesOutstanding', 'us-gaap:CommonStockSharesOutstanding'],
  buyback_shares: ['us-gaap:StockRepurchasedDuringPeriodShares', 'us-gaap:TreasuryStockSharesAcquired'],
};
const unitOf = (k) => (k === 'eps_diluted' ? 'USD/shares' : k === 'shares_outstanding' || k === 'buyback_shares' ? 'shares' : 'USD');

/** One revenue measure per company. Merging revenue tags per period mixed a sub-line with the total (SEZL: contract
 *  revenue 12.0M beside total Revenues 125.6M for FY2022). The primary tag is the one that reports the latest fiscal year,
 *  and of those the largest value there: the total-revenue tag. Another tag may fill a year the primary lacks only when it
 *  is the same measure under a renamed tag: it shares at least one fiscal year with the primary and agrees within 0.5% on
 *  every shared year (INOD, MDGL moved tags in 2023). A tag that disagrees is never used, so all years show one measure. */
const revenueChoice = new Map();
export function revenueConcepts(cf, before) {
  const k = `${cf.cik}|${before || ''}`;
  if (revenueChoice.has(k)) return revenueChoice.get(k);
  const fy = Object.fromEntries(CONCEPTS.revenue.map((c) => [c, new Map(byPeriod(cf, [c], 'USD', before, isFY).map((r) => [r.end, r.val]))]));
  const latest = (c) => [...fy[c].keys()].sort().at(-1) || '';
  const ranked = CONCEPTS.revenue.filter((c) => fy[c].size)
    .sort((x, y) => latest(y).localeCompare(latest(x)) || (fy[y].get(latest(y)) - fy[x].get(latest(x))));
  const primary = ranked[0] || CONCEPTS.revenue[0];
  const sameMeasure = (c) => {
    const shared = [...fy[c].keys()].filter((e) => fy[primary].has(e));
    return shared.length > 0 && shared.every((e) => Math.abs(fy[c].get(e) - fy[primary].get(e)) <= 0.005 * Math.max(Math.abs(fy[primary].get(e)), 1));
  };
  const list = [primary, ...ranked.slice(1).filter(sameMeasure)];
  revenueChoice.set(k, list);
  return list;
}
const conceptsFor = (cf, key, before) => (key === 'revenue' ? revenueConcepts(cf, before) : CONCEPTS[key]);

/** Annual (10-K, ~12-month) values, last `n` fiscal years before `before`. */
export function annual(cf, key, before, n = 5) {
  return byPeriod(cf, conceptsFor(cf, key, before), unitOf(key), before, isFY).slice(-n).map((r) => cited(cf, r));
}

/** Discrete quarters: reported 3-month values; where a filer reports only year-to-date (cash flow, D&A, Q4),
 *  the quarter is the difference of consecutive YTD values sharing one fiscal-year start (e.g. Q4 = FY − 9M). */
export function quarters(cf, key, before) {
  const unit = unitOf(key);
  const isDur = (r) => r.start && /^10-[QK]/.test(r.form) && days(r.start, r.end) > 80 && days(r.start, r.end) < 380;
  const all = byPeriod(cf, conceptsFor(cf, key, before), unit, before, isDur);
  const round = (v) => (unit === 'USD/shares' ? Math.round(v * 1e4) / 1e4 : v);
  const out = new Map(all.filter(isQ).map((r) => [r.end, cited(cf, r)]));
  const byStart = new Map();
  for (const r of all) byStart.set(r.start, [...(byStart.get(r.start) || []), r]);
  for (const ytd of byStart.values()) {
    ytd.sort((a, b) => a.end.localeCompare(b.end));
    for (let i = 1; i < ytd.length; i++) {
      const [prev, cur] = [ytd[i - 1], ytd[i]];
      const gap = days(prev.end, cur.end);
      if (out.has(cur.end) || gap < 80 || gap > 100) continue;
      out.set(cur.end, { ...cited(cf, cur), value: round(cur.val - prev.val), period_start: prev.end, derived_from_ytd: true,
        formula: `${cur.concept} ${cur.form} YTD to ${cur.end} (${cur.val}) − YTD to ${prev.end} (${prev.val})`,
        source_urls: [...new Set([filingIndexUrl(cf.cik, cur.accn), filingIndexUrl(cf.cik, prev.accn)])] });
    }
  }
  return [...out.values()].sort((a, b) => a.period_end.localeCompare(b.period_end));
}

/** Latest instant (balance-sheet) value before `before`. */
export function latestInstant(cf, key, before) {
  const keep = key === 'shares_outstanding' ? (r) => !r.start : isInstant;
  const all = byPeriod(cf, CONCEPTS[key], unitOf(key), before, keep);
  const r = all.at(-1);
  return r ? cited(cf, r) : missing(`${key}: no ${CONCEPTS[key].join(' / ')} before ${before}`);
}
/** Instant value at a given period end (for multi-year balance-sheet windows). */
export function instantAt(cf, key, end, before) {
  const r = byPeriod(cf, CONCEPTS[key], unitOf(key), before, isInstant).find((x) => x.end === end);
  return r ? cited(cf, r) : missing(`${key}: none at ${end}`);
}

/** Total debt = LongTermDebt (or noncurrent + current) + short-term borrowings + commercial paper, all at the same period end. */
export function totalDebt(cf, before, end) {
  const get = (k) => (end ? instantAt(cf, k, end, before) : latestInstant(cf, k, before));
  const anchor = end || [get('cash'), get('equity')].find((x) => x.state === 'ok')?.period_end;
  if (!anchor) return missing('no balance sheet before run date');
  const at = (k) => instantAt(cf, k, anchor, before);
  const lt = at('debt_lt_total');
  const parts = lt.state === 'ok' ? [lt] : [at('debt_lt_noncurrent'), at('debt_lt_current')].filter((x) => x.state === 'ok');
  for (const k of ['debt_short', 'commercial_paper']) { const v = at(k); if (v.state === 'ok') parts.push(v); }
  return {
    value: parts.reduce((s, p) => s + p.value, 0), unit: 'USD', state: 'ok', source: 'EDGAR', period_end: anchor,
    as_of: anchor, as_of_kind: 'period_end', source_url: parts[0]?.source_url || null,
    inputs: Object.fromEntries(parts.map((p) => [p.concept, p])),
    note: parts.length ? undefined : 'no debt concepts reported at this period end; treated as zero debt',
  };
}

/** Bundle for one ticker: five FY revenue and margins (pick-page charts), TTM inputs, balance sheet, latest filing. */
export async function financials(ticker, before) {
  const p = await profile(ticker, before);
  if (p.state !== 'ok') return p;
  const cf = await companyFacts(p.cik);
  if (cf.state !== 'ok') return { ...p, companyfacts: cf };
  const rev = annual(cf, 'revenue', before, 6);
  const pick = (key) => Object.fromEntries(annual(cf, key, before, 8).map((r) => [r.period_end, r]));
  const gp = pick('gross_profit'), cor = pick('cost_of_revenue'), op = pick('operating_income'), ni = pick('net_income');
  const pct = (num, den, name) => num && den?.value
    ? { value: (100 * num.value) / den.value, unit: '%', state: 'ok', source: 'derived', formula: `${name} ÷ revenue × 100`,
        inputs: { [name]: num, revenue: den }, source_urls: [...new Set([num.source_url, den.source_url])], as_of: den.period_end, as_of_kind: 'period_end' }
    : missing(`${name} or revenue absent for this fiscal year`);
  const fyRows = rev.slice(-5).map((r) => {
    const g = gp[r.period_end] || (cor[r.period_end] && { ...cor[r.period_end], value: r.value - cor[r.period_end].value, concept: 'revenue − cost of revenue' });
    return { fy: r.fy, period_end: r.period_end, filed: r.filed, filing_url: r.source_url, revenue: r,
      gross_margin: pct(g, r, 'gross profit'), operating_margin: pct(op[r.period_end], r, 'operating income'), net_margin: pct(ni[r.period_end], r, 'net income') };
  });
  return {
    ...p, facts_url: cf.source_url, run_date: before || null,
    revenue_concepts: revenueConcepts(cf, before),
    financials: fyRows,
    ttm_inputs: {
      revenue_q: quarters(cf, 'revenue', before).slice(-8),
      eps_diluted_q: quarters(cf, 'eps_diluted', before).slice(-8),
      operating_income_q: quarters(cf, 'operating_income', before).slice(-4),
      dna_q: quarters(cf, 'dna', before).slice(-4),
      operating_cash_flow_q: quarters(cf, 'operating_cash_flow', before).slice(-8),
      capex_q: quarters(cf, 'capex', before).slice(-8),
    },
    annual_series: Object.fromEntries(['revenue', 'eps_diluted', 'operating_income', 'dna', 'operating_cash_flow', 'capex', 'net_income', 'pretax_income', 'income_tax']
      .map((k) => [k, annual(cf, k, before, 6)])),
    balance_sheet: {
      cash: latestInstant(cf, 'cash', before), equity: latestInstant(cf, 'equity', before),
      total_debt: totalDebt(cf, before), shares_outstanding: latestInstant(cf, 'shares_outstanding', before),
    },
    balance_sheet_fy: rev.map((r) => ({ period_end: r.period_end, cash: instantAt(cf, 'cash', r.period_end, before),
      equity: instantAt(cf, 'equity', r.period_end, before), total_debt: totalDebt(cf, before, r.period_end) })),
    requests: stats(),
  };
}

// ---------- Form 4 / ownership ----------
export async function form4List(ticker, since) {
  const id = await lookupTicker(ticker);
  if (id.state !== 'ok') return id;
  const subs = await submissions(id.cik);
  if (subs.state !== 'ok') return subs;
  return subs.filings.filter((f) => f.form === '4' && (!since || f.filingDate >= since)).map((f) => ({
    form: '4', filed: f.filingDate, accn: f.accn, source_url: filingIndexUrl(id.cik, f.accn),
    xml_url: filingDocUrl(id.cik, f.accn, f.primaryDocument.replace(/^xslF345X\d+\//, '')), as_of: f.filingDate, as_of_kind: 'published',
  }));
}
/** Parse one Form 4 XML: owner, role and non-derivative transactions (code P = open-market buy, S = sale). */
export async function form4Transactions(xmlUrl) {
  const r = await secGet(xmlUrl, { as: 'text' });
  if (!r.ok) return missing(`form4: ${r.error}`, { source_url: xmlUrl });
  const x = r.data;
  const tag = (s, t) => s.match(new RegExp(`<${t}>\\s*(?:<value>)?\\s*([^<]*)`))?.[1]?.trim();
  const tx = [...x.matchAll(/<nonDerivativeTransaction>([\s\S]*?)<\/nonDerivativeTransaction>/g)].map(([, t]) => ({
    date: tag(t, 'transactionDate'), code: tag(t, 'transactionCode'), shares: Number(tag(t, 'transactionShares')),
    price: Number(tag(t, 'transactionPricePerShare')) || null, acquired_disposed: tag(t, 'transactionAcquiredDisposedCode'),
  }));
  return { state: 'ok', source_url: xmlUrl, owner: tag(x, 'rptOwnerName'), officer_title: tag(x, 'officerTitle') || null,
    is_director: tag(x, 'isDirector') === '1' || tag(x, 'isDirector') === 'true', transactions: tx,
    purchases_usd: tx.filter((t) => t.code === 'P').reduce((s, t) => s + t.shares * (t.price || 0), 0) };
}
/** SC 13D / 13G filings about the issuer (subject company). 13F holdings are filed by managers, not indexed per issuer:
 *  per-issuer 13F positions are data_missing unless a manager's 13F is fetched directly by CIK. */
export async function ownershipFilings(ticker, since) {
  const id = await lookupTicker(ticker);
  if (id.state !== 'ok') return id;
  const subs = await submissions(id.cik);
  if (subs.state !== 'ok') return subs;
  return subs.filings.filter((f) => /^SC 13[DG]|^SCHEDULE 13[DG]/.test(f.form) && (!since || f.filingDate >= since))
    .map((f) => ({ form: f.form, filed: f.filingDate, source_url: filingIndexUrl(id.cik, f.accn), as_of: f.filingDate, as_of_kind: 'published' }));
}
/** A manager's 13F-HR filings (by the manager's CIK), for checking a named fund's position. */
export async function thirteenFList(managerCik, since) {
  const subs = await submissions(managerCik);
  if (subs.state !== 'ok') return subs;
  return subs.filings.filter((f) => /^13F-HR/.test(f.form) && (!since || f.filingDate >= since))
    .map((f) => ({ form: f.form, filed: f.filingDate, period_end: f.reportDate, source_url: filingIndexUrl(managerCik, f.accn) }));
}

// ---------- CLI ----------
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const [cmd, ticker, ...rest] = process.argv.slice(2);
  const opt = (k) => { const i = rest.indexOf(`--${k}`); return i >= 0 ? rest[i + 1] : undefined; };
  const before = opt('before') || new Date().toISOString().slice(0, 10);
  const run = {
    lookup: () => lookupTicker(ticker),
    profile: () => profile(ticker, before),
    financials: () => financials(ticker, before),
    form4: async () => {
      const list = await form4List(ticker, opt('since'));
      const n = Number(opt('parse') || 0);
      if (!Array.isArray(list) || !n) return list;
      return Promise.all(list.slice(-n).map(async (f) => ({ ...f, parsed: await form4Transactions(f.xml_url) })));
    },
    ownership: () => ownershipFilings(ticker, opt('since')),
    fact: async () => {
      const id = await lookupTicker(ticker);
      const cf = await companyFacts(id.cik);
      return cf.state === 'ok' ? rows(cf, rest[0], opt('unit'), before).slice(-12) : cf;
    },
  }[cmd];
  if (!run) { console.error('usage: node scripts/edgar.mjs <lookup|profile|financials|form4|ownership|fact> TICKER [...]'); process.exit(1); }
  run().then((o) => console.log(JSON.stringify(o, null, 2))).catch((e) => { console.error(String(e.message)); process.exit(1); });
}
