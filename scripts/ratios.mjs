// Derived ratios exactly per spec §3 "Derived ratios". Pure functions over cited figures; no network.
//   TTM          = sum of the last four quarters
//   P/E          = price ÷ TTM diluted EPS
//   PEG          = P/E ÷ (3-year EPS CAGR × 100)
//   Rule of 40   = revenue growth % + FCF margin %          (FCF = operating cash flow − capex)
//   Net debt/EBITDA uses TTM EBITDA                         (EBITDA = operating income + D&A; net debt = total debt − cash)
//   ADV          = 3-month average shares traded × price
//   P/B          = price ÷ (stockholders' equity ÷ shares outstanding)
//   ROIC         = operating income × (1 − tax rate) ÷ (total debt + equity − cash)   (spec names ROIC, gives no formula; this is the one used)
// Every result is a figure: { value, unit, state: ok|data_missing, source: 'derived', formula, inputs, source_urls, as_of, as_of_kind }.
// Any missing or non-positive input that makes a ratio undefined returns state data_missing with a reason; nothing is estimated.
//
// CLI (from ): node scripts/ratios.mjs AAPL --price 230.10,230.45 --price-urls URL1,URL2 --price-date YYYY-MM-DD [--adv-shares N] [--before YYYY-MM-DD]

import { fileURLToPath } from 'node:url';

const DAY = 86400000;
const ok = (f) => f && f.state === 'ok' && Number.isFinite(f.value);
const urls = (...fs) => [...new Set(fs.flatMap((f) => (f ? [...(f.source_urls || []), f.source_url].filter(Boolean) : [])))];
const missing = (name, reason, inputs = {}) => ({ value: null, state: 'data_missing', source: 'derived', name, reason, inputs });
const derived = (name, value, unit, formula, inputs, asOf, asOfKind = 'quote_date') => ({
  value, unit, state: 'ok', source: 'derived', name, formula, inputs, source_urls: urls(...Object.values(inputs)), as_of: asOf, as_of_kind: asOfKind,
});

/** Price rule (spec §3): two independent pages, different domains, agree within 0.5%, else data_missing. Uses the first page's close. */
export function twoSourcePrice(values, sourceUrls, quoteDate) {
  const [a, b] = values.map(Number);
  const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return null; } };
  const base = { unit: 'USD/share', source: 'price page', values_seen: [a, b], source_urls: sourceUrls, as_of: quoteDate, as_of_kind: 'quote_date' };
  if (values.length !== 2 || sourceUrls.length !== 2) return { ...base, value: null, state: 'data_missing', reason: 'need exactly two quote pages' };
  if (!(a > 0 && b > 0)) return { ...base, value: null, state: 'data_missing', reason: 'a quote page gave no price' };
  if (host(sourceUrls[0]) === host(sourceUrls[1])) return { ...base, value: null, state: 'data_missing', reason: 'both pages on one domain' };
  const diff = Math.abs(a - b) / Math.min(a, b);
  if (diff > 0.005) return { ...base, value: null, state: 'data_missing', reason: `pages differ by ${(diff * 100).toFixed(2)}% (> 0.5%)` };
  return { ...base, value: a, state: 'ok', diff_pct: Number((diff * 100).toFixed(3)) };
}

/** TTM = sum of the last four quarters; the four must be consecutive (80–100 days apart). */
export function ttm(quarters, name = 'TTM') {
  const q = (quarters || []).filter(ok).slice(-4);
  if (q.length < 4) return missing(name, `only ${q.length} quarters available`);
  for (let i = 1; i < 4; i++) {
    const gap = (Date.parse(q[i].period_end) - Date.parse(q[i - 1].period_end)) / DAY;
    if (gap < 80 || gap > 100) return missing(name, `quarters not consecutive (${q[i - 1].period_end} → ${q[i].period_end})`);
  }
  const value = q.reduce((s, x) => s + x.value, 0);
  return derived(name, q[0].unit === 'USD/shares' ? Math.round(value * 1e4) / 1e4 : value, q[0].unit, 'sum of the last four quarters',
    Object.fromEntries(q.map((x) => [x.period_end, x])), q[3].period_end, 'period_end');
}

export function pe(price, ttmEps) {
  if (!ok(price) || !ok(ttmEps)) return missing('P/E', 'price or TTM diluted EPS missing', { price, ttm_eps: ttmEps });
  if (ttmEps.value <= 0) return missing('P/E', 'TTM diluted EPS is zero or negative, so P/E is undefined', { price, ttm_eps: ttmEps });
  return derived('P/E', price.value / ttmEps.value, 'x', 'price ÷ TTM diluted EPS', { price, ttm_eps: ttmEps }, price.as_of);
}

/** 3-year EPS CAGR from annual diluted EPS: latest FY vs the FY three years earlier. */
export function epsCagr3(annualEps) {
  const a = (annualEps || []).filter(ok);
  if (a.length < 4) return missing('EPS 3-year CAGR', `only ${a.length} fiscal years of EPS`);
  const [first, last] = [a.at(-4), a.at(-1)];
  if (first.value <= 0 || last.value <= 0) return missing('EPS 3-year CAGR', 'EPS not positive at both ends of the window', { first, last });
  return derived('EPS 3-year CAGR', (last.value / first.value) ** (1 / 3) - 1, 'ratio', '(EPS latest FY ÷ EPS three FYs earlier)^(1/3) − 1',
    { eps_start: first, eps_end: last }, last.period_end, 'period_end');
}

export function peg(peFig, cagr) {
  if (!ok(peFig) || !ok(cagr)) return missing('PEG', 'P/E or EPS CAGR missing', { pe: peFig, eps_cagr_3y: cagr });
  if (cagr.value <= 0) return missing('PEG', 'EPS CAGR is zero or negative, so PEG is undefined', { pe: peFig, eps_cagr_3y: cagr });
  return derived('PEG', peFig.value / (cagr.value * 100), 'x', 'P/E ÷ (3-year EPS CAGR × 100)', { pe: peFig, eps_cagr_3y: cagr }, peFig.as_of);
}

export function pb(price, equity, shares) {
  if (!ok(price) || !ok(equity) || !ok(shares)) return missing('P/B', 'price, equity or shares missing', { price, equity, shares });
  if (equity.value <= 0) return missing('P/B', 'stockholders equity is zero or negative', { price, equity, shares });
  return derived('P/B', price.value / (equity.value / shares.value), 'x', 'price ÷ (stockholders equity ÷ shares outstanding)', { price, equity, shares }, price.as_of);
}

export function marketCap(price, shares) {
  if (!ok(price) || !ok(shares)) return missing('Market cap', 'price or shares missing', { price, shares });
  return derived('Market cap', price.value * shares.value, 'USD', 'price × shares outstanding', { price, shares }, price.as_of);
}

/** Rule of 40 for one period: revenue growth % + FCF margin %. */
export function ruleOf40(revenue, priorRevenue, ocf, capex, asOf) {
  const inputs = { revenue, prior_revenue: priorRevenue, operating_cash_flow: ocf, capex };
  if (![revenue, priorRevenue, ocf, capex].every(ok) || priorRevenue.value <= 0 || revenue.value <= 0) return missing('Rule of 40', 'an input is missing', inputs);
  const growth = (100 * (revenue.value - priorRevenue.value)) / priorRevenue.value;
  const fcfMargin = (100 * (ocf.value - capex.value)) / revenue.value;
  return { ...derived('Rule of 40', growth + fcfMargin, '%', 'revenue growth % + FCF margin % (FCF = operating cash flow − capex)', inputs, asOf, 'period_end'),
    parts: { revenue_growth_pct: growth, fcf_margin_pct: fcfMargin } };
}

export function netDebtToEbitda(totalDebt, cash, ttmOperatingIncome, ttmDna, asOf) {
  const inputs = { total_debt: totalDebt, cash, ttm_operating_income: ttmOperatingIncome, ttm_dna: ttmDna };
  if (![totalDebt, cash, ttmOperatingIncome, ttmDna].every(ok)) return missing('Net debt/EBITDA', 'an input is missing', inputs);
  const ebitda = ttmOperatingIncome.value + ttmDna.value;
  if (ebitda <= 0) return missing('Net debt/EBITDA', 'EBITDA is zero or negative, so the ratio is undefined', inputs);
  return { ...derived('Net debt/EBITDA', (totalDebt.value - cash.value) / ebitda, 'x', '(total debt − cash) ÷ EBITDA (operating income + D&A)', inputs, asOf || cash.as_of, 'period_end'),
    parts: { net_debt: totalDebt.value - cash.value, ebitda } };
}

export function roic(operatingIncome, pretax, tax, totalDebt, equity, cash, asOf) {
  const inputs = { operating_income: operatingIncome, pretax_income: pretax, income_tax: tax, total_debt: totalDebt, equity, cash };
  if (!Object.values(inputs).every(ok)) return missing('ROIC', 'an input is missing', inputs);
  if (pretax.value <= 0) return missing('ROIC', 'pretax income not positive, so tax rate is undefined', inputs);
  const taxRate = Math.min(Math.max(tax.value / pretax.value, 0), 1);
  const invested = totalDebt.value + equity.value - cash.value;
  if (invested <= 0) return missing('ROIC', 'invested capital is zero or negative', inputs);
  return { ...derived('ROIC', (100 * operatingIncome.value * (1 - taxRate)) / invested, '%', 'operating income × (1 − tax rate) ÷ (total debt + equity − cash) × 100', inputs, asOf, 'period_end'),
    parts: { tax_rate: taxRate, invested_capital: invested } };
}

/** ADV in USD = 3-month average shares traded (from a quote page) × price. */
export function adv(avgShares3m, price) {
  if (!ok(avgShares3m) || !ok(price)) return missing('ADV', 'average volume or price missing', { avg_shares_3m: avgShares3m, price });
  return derived('ADV', avgShares3m.value * price.value, 'USD', '3-month average shares traded × price', { avg_shares_3m: avgShares3m, price }, price.as_of);
}

/** All ratios for one ticker from an edgar.mjs financials() bundle and a twoSourcePrice() figure. */
export function ratiosFor(fin, price, avgShares3m) {
  const t = fin.ttm_inputs, bs = fin.balance_sheet, an = fin.annual_series;
  const ttmEps = ttm(t.eps_diluted_q, 'TTM diluted EPS');
  const peFig = pe(price, ttmEps);
  const byEnd = (arr) => Object.fromEntries((arr || []).map((x) => [x.period_end, x]));
  const [ocf, capex] = [byEnd(an.operating_cash_flow), byEnd(an.capex)];
  const rev = an.revenue || [];
  const r40_by_fy = rev.slice(1).map((r, i) => ({ fy: r.fy, period_end: r.period_end, ...ruleOf40(r, rev[i], ocf[r.period_end], capex[r.period_end], r.period_end) }));
  const [oi, dna, pre, tax] = [byEnd(an.operating_income), byEnd(an.dna), byEnd(an.pretax_income), byEnd(an.income_tax)];
  const bsfy = byEnd(fin.balance_sheet_fy);
  const roic_by_fy = rev.map((r) => ({ fy: r.fy, period_end: r.period_end,
    ...roic(oi[r.period_end], pre[r.period_end], tax[r.period_end], bsfy[r.period_end]?.total_debt, bsfy[r.period_end]?.equity, bsfy[r.period_end]?.cash, r.period_end) }));
  const nd_by_fy = rev.map((r) => ({ fy: r.fy, period_end: r.period_end,
    ...netDebtToEbitda(bsfy[r.period_end]?.total_debt, bsfy[r.period_end]?.cash, oi[r.period_end], dna[r.period_end], r.period_end) }));
  const ttmOi = ttm(t.operating_income_q, 'TTM operating income');
  const ttmDna = ttm(t.dna_q, 'TTM D&A');
  const ttmRev = ttm(t.revenue_q, 'TTM revenue');
  const priorRev = ttm((t.revenue_q || []).slice(0, -4), 'prior TTM revenue');
  return {
    price,
    ttm_eps: ttmEps,
    pe: peFig,
    peg: peg(peFig, epsCagr3(an.eps_diluted)),
    pb: pb(price, bs.equity, bs.shares_outstanding),
    market_cap: marketCap(price, bs.shares_outstanding),
    net_debt_ebitda: netDebtToEbitda(bs.total_debt, bs.cash, ttmOi, ttmDna),
    net_debt_ebitda_by_fy: nd_by_fy,
    rule_of_40: ruleOf40(ttmRev, priorRev, ttm(t.operating_cash_flow_q, 'TTM operating cash flow'), ttm(t.capex_q, 'TTM capex'), ttmRev.as_of),
    rule_of_40_by_fy: r40_by_fy,
    roic_by_fy,
    roic: roic_by_fy.at(-1) || missing('ROIC', 'no fiscal year'),
    adv: adv(avgShares3m, price),
  };
}

// ---------- CLI ----------
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const { financials } = await import('./edgar.mjs');
  const [ticker, ...rest] = process.argv.slice(2);
  const opt = (k) => { const i = rest.indexOf(`--${k}`); return i >= 0 ? rest[i + 1] : undefined; };
  const before = opt('before') || new Date().toISOString().slice(0, 10);
  const price = twoSourcePrice((opt('price') || '').split(',').filter(Boolean), (opt('price-urls') || '').split(',').filter(Boolean), opt('price-date') || before);
  const advShares = opt('adv-shares') ? { value: Number(opt('adv-shares')), unit: 'shares', state: 'ok', source: 'price page', source_url: price.source_urls?.[0], as_of: price.as_of } : null;
  const fin = await financials(ticker, before);
  if (fin.state !== 'ok') { console.log(JSON.stringify(fin, null, 2)); process.exit(0); }
  const r = ratiosFor(fin, price, advShares);
  const brief = (f) => (f.state === 'ok' ? Number(f.value.toPrecision(6)) : `data_missing: ${f.reason}`);
  console.log(JSON.stringify({
    ticker: fin.ticker, run_date: before, price: brief(price), ttm_eps: brief(r.ttm_eps), pe: brief(r.pe), peg: brief(r.peg), pb: brief(r.pb),
    market_cap: brief(r.market_cap), net_debt_ebitda: brief(r.net_debt_ebitda), rule_of_40: brief(r.rule_of_40), roic_latest_fy: brief(r.roic), adv: brief(r.adv),
    rule_of_40_by_fy: r.rule_of_40_by_fy.map((x) => [x.fy, brief(x)]), roic_by_fy: r.roic_by_fy.map((x) => [x.fy, brief(x)]),
    net_debt_ebitda_by_fy: r.net_debt_ebitda_by_fy.map((x) => [x.fy, brief(x)]),
  }, null, 2));
  if (rest.includes('--full')) console.log(JSON.stringify(r, null, 2));
}
