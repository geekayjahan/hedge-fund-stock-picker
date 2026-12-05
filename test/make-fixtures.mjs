// Writes synthetic run fixtures for validate-run.mjs: test/fixtures/good-run.json and test/fixtures/thin-funnel.json.
// Tickers (SYN01…) and figures are invented; re-run after rules.json changes so rules_sha256 matches.
//   node test/make-fixtures.mjs
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { CRITERIA } from '../scripts/validate-run.mjs';

const root = new URL('../', import.meta.url);
const rulesBuf = readFileSync(new URL('rules.json', root));
const RUN = '2026-12-05', QUOTE = '2026-12-04';
const T = Array.from({ length: 32 }, (_, i) => `SYN${String(i + 1).padStart(2, '0')}`);
const cik = (t) => String(9000000 + Number(t.slice(3))).padStart(10, '0');
const sec = (t, n = 1) => `https://www.sec.gov/Archives/edgar/data/${Number(cik(t))}/00009${cik(t).slice(-5)}2600000${n}/0000${cik(t).slice(-6)}-26-00000${n}-index.htm`;
const web = (t, site = 'reuters.com') => `https://www.${site}/markets/companies/${t.toLowerCase()}`;
const edgarCite = (t, n = 1, end = '2026-09-30') => ({ source_url: sec(t, n), as_of: end, as_of_kind: 'period_end' });
const webCite = (t, site) => ({ source_url: web(t, site), as_of: '2026-11-20', as_of_kind: 'published' });
const cat = (i) => (i < 3 ? 'Biotech/Pharma' : i < 6 ? 'AI-enhanced' : i < 16 ? 'Growth' : 'Value');
const TEST = { 'Biotech/Pharma': 'SIC 2834/2836/8731', 'AI-enhanced': 'AI revenue >20%', Growth: '3-year revenue CAGR >25%', Value: 'none met' };

const universe = T.map((t, i) => ({ ticker: t, name: `Synthetic ${t} Inc.`, cik: cik(t), exchange: i % 2 ? 'NYSE' : 'Nasdaq',
  sic: i < 3 ? '2834' : '7372', has_10k: true, found_by: { query: `transformational growth ${t}`, ...webCite(t) } }));
const categories = Object.fromEntries(T.map((t, i) => [t, { category: cat(i), test_met: TEST[cat(i)],
  evidence: i < 3 ? { source_url: `https://data.sec.gov/submissions/CIK${cik(t)}.json`, as_of: RUN, as_of_kind: 'retrieved' } : edgarCite(t),
  notes: cat(i) === 'Growth' ? 'AI share not disclosed' : undefined }]));

const fig = (t, value, unit, extra = {}) => ({ value, unit, state: 'ok', source: 'EDGAR', form: '10-Q', filed: '2026-11-05', ...edgarCite(t), ...extra });
const step1States = (t, i) => {
  const s = {
    '1b-LIQ-ADV': { state: 'pass', value: { value: 2.5e7, unit: 'USD', state: 'ok', source: 'derived', source_urls: [sec(t), `https://www.nasdaq.com/market-activity/stocks/${t.toLowerCase()}`], as_of: QUOTE, as_of_kind: 'quote_date' }, reason: 'ADV $25M > $10M.', source: edgarCite(t) },
    '1b-HYPE-MEME': { state: 'pass', value: null, reason: 'no evidence of failure found', query: `${t} meme stock reddit wallstreetbets 2026`, source: null },
    '1b-VF-PEG': cat(i) === 'Biotech/Pharma' ? { state: 'not_checked', value: null, reason: 'PEG is not checked for Biotech/Pharma.', source: null }
      : { state: 'pass', value: null, branches: [{ text: 'PEG', result: 'pass' }, { text: 'TAM', result: 'not_checked' }], reason: 'PEG under the category threshold.', source: edgarCite(t) },
  };
  if (cat(i) === 'Growth') s['1b-GRO-RETENTION'] = { state: 'data_missing', value: null, reason: 'Retention not disclosed in the 10-K.', source: null };
  return s;
};
const cut = (t, rule_id, reason, source, extra = {}) => ({ ticker: t, rule_id, reason, source, ...extra });

// ---- Step 1: 6 cuts
const s1cuts = [
  cut('SYN03', '1b-BIO-RUNWAY', 'Cash covers about 14 months of burn, under the 24-month floor.', edgarCite('SYN03')),
  cut('SYN05', '1b-HYPE-IPO', 'First 424B4 prospectus was filed under 12 months before the run date.', { source_url: sec('SYN05', 2), as_of: '2026-03-02', as_of_kind: 'published' }),
  cut('SYN08', '1b-LIQ-MCAP', 'Market cap is $150M, below both the $300M and $200M branches.', edgarCite('SYN08'),
    { failed_branches: [{ text: 'Market cap >$300M for adequate liquidity', result: 'fail' }, { text: '>$200M if breakthrough technology with institutional backing', result: 'fail' }] }),
  cut('SYN12', '1b-GRO-REVG', 'Revenue grew 18% in the latest fiscal year, under 25%.', edgarCite('SYN12')),
  cut('SYN20', '1b-VAL-PE', 'P/E is 27.4, above 20.', { source_urls: [sec('SYN20'), 'https://www.nasdaq.com/market-activity/stocks/syn20'], as_of: QUOTE, as_of_kind: 'quote_date' }),
  cut('SYN21', '1b-HYPE-MEME', 'Reuters describes the stock as a Reddit favourite after a 300% swing in October.', webCite('SYN21')),
];
const after = (list, cuts) => list.filter((t) => !cuts.some((c) => c.ticker === t));
const s1surv = after(T, s1cuts);
const rs1 = Object.fromEntries(T.map((t, i) => [t, step1States(t, i)]));
for (const c of s1cuts) rs1[c.ticker][c.rule_id] = { state: 'fail', value: null, reason: c.reason, source: c.source, ...(c.failed_branches ? { branches: c.failed_branches } : {}) };
const step1 = { step: 1, prompt: '1.a+1.b', count_in: 32, count_out: s1surv.length, inputs: 'rules.json; edgar.mjs profile/financials; web search', survivors: s1surv, categories, cuts: s1cuts, rule_states: rs1 };

// ---- Step 2
const s2cutsFor = (tickers) => tickers.map((t, k) => [
  cut(t, '2-SENT-MENTIONS', 'It drew about 240 mentions on the named subreddits last month, over 100.', webCite(t, 'reddit.com')),
  cut(t, '2-AH-DOWNGRADES', 'Seven analyst downgrades in the last six months exceed five.', webCite(t)),
  cut(t, '2-AH-OPTIONS', 'Call volume tripled with no catalyst, which the cited report calls speculative.', webCite(t, 'barrons.com')),
  cut(t, '2-AH-RETAIL', 'Retail investors made up about 62% of volume, over half.', webCite(t, 'bloomberg.com')),
][k % 4]);
const s2 = (cuts) => ({ step: 2, prompt: '2', count_in: s1surv.length, count_out: s1surv.length - cuts.length, inputs: 'web search', survivors: after(s1surv, cuts), cuts,
  rule_states: Object.fromEntries(cuts.map((c) => [c.ticker, { [c.rule_id]: { state: 'fail', value: null, reason: c.reason, source: c.source } }])) });

// ---- good run: Step 2 cuts 4, Step 3 excludes 2 and ranks 20 (tie at 15th), 15 picks
const step2 = s2(s2cutsFor(['SYN02', 'SYN09', 'SYN16', 'SYN30']));
const s3excl = [cut('SYN11', '3-STP-ONETIME', 'A one-time asset sale gain made up most of last year\'s net income.', edgarCite('SYN11')),
  cut('SYN27', '3-STP-CYCLICAL', 'The cited filing ties the revenue jump to a memory-price peak.', edgarCite('SYN27'))];
const scored = after(step2.survivors, s3excl);
// rank order: reverse alphabetical, so ties cannot be resolved by ticker alone; ranks 15 and 16 tie on mean
const order = [...scored].reverse();
const scoreRow = (t, sum, fqBump = 0) => {
  const s = Array(9).fill(Math.floor(sum / 9));
  for (let k = 0; k < sum % 9; k++) s[k === 2 ? 8 : k] += 1;
  if (fqBump) { s[2] += fqBump; s[8] -= fqBump; }
  const criteria = CRITERIA.map((name, k) => ({ name, score: s[k], sentence: `${name} rests on the cited filing for ${t}.`, source: k === 2 ? edgarCite(t) : null }));
  return { criteria, mean: Number((s.reduce((a, b) => a + b, 0) / 9).toFixed(4)) };
};
const scores = {};
order.forEach((t, k) => { scores[t] = k === 14 ? scoreRow(t, 54, 1) : k === 15 ? scoreRow(t, 54) : scoreRow(t, k < 14 ? 80 - k : 50 - k); });
order.forEach((t, k) => { scores[t].rank = k + 1; });
const rankCuts = order.slice(15).map((t) => ({ ticker: t, rule_id: '3-RANK', reason: `Ranked ${scores[t].rank} of ${order.length}, below the top 15.`, mean_score: scores[t].mean }));
const picksT = order.slice(0, 15);
const step3 = { step: 3, prompt: '3', count_in: step2.survivors.length, count_out: picksT.length, inputs: 'web search; edgar.mjs', survivors: picksT,
  cuts: [...s3excl, ...rankCuts], scores, tie_break: 'mean desc, then Financial Quality desc, then ticker A-Z',
  rule_states: Object.fromEntries(s3excl.map((c) => [c.ticker, { [c.rule_id]: { state: 'fail', value: null, reason: c.reason, source: c.source } }])) };
const step4 = { step: 4, prompt: '4', count_in: 15, count_out: 15, inputs: 'pick-page content only', survivors: picksT, cuts: [] };

const pick = (t, k) => {
  const q1 = `https://www.nasdaq.com/market-activity/stocks/${t.toLowerCase()}`, q2 = `https://www.marketwatch.com/investing/stock/${t.toLowerCase()}`;
  const price = k === 3
    ? { value: null, state: 'data_missing', reason: 'pages differ by 0.9%', source_urls: [q1, q2], values_seen: [50, 50.45], as_of: QUOTE, as_of_kind: 'quote_date' }
    : { value: 50 + k, state: 'ok', source: 'price page', source_urls: [q1, q2], values_seen: [50 + k, 50.1 + k], as_of: QUOTE, as_of_kind: 'quote_date' };
  const eps = fig(t, 2.5, 'USD/share');
  const ratio = (v) => (price.state === 'ok'
    ? { value: v, unit: 'x', state: 'ok', source: 'derived', formula: 'price ÷ TTM diluted EPS', inputs: { price, ttm_eps: eps }, source_urls: [sec(t), q1], as_of: QUOTE, as_of_kind: 'quote_date' }
    : { value: null, unit: 'x', state: 'data_missing', source: 'derived', reason: 'price is data_missing', inputs: { price, ttm_eps: eps } });
  const fy = [2022, 2023, 2024, 2025, 2026].map((y, j) => {
    const end = `${y}-06-30`, filed = `${y}-08-2${j}`;
    const pct = (v) => ({ value: v, unit: '%', state: 'ok', source: 'derived', source_urls: [sec(t, j + 1)], as_of: end, as_of_kind: 'period_end' });
    return { fy: y, period_end: end, filed, filing_url: sec(t, j + 1), revenue: fig(t, 1e9 * (1 + j * 0.3), 'USD', { form: '10-K', filed, source_url: sec(t, j + 1), as_of: end }),
      gross_margin: pct(55 + j), operating_margin: pct(18 + j), net_margin: pct(12 + j) };
  });
  return {
    ticker: t, name: `Synthetic ${t} Inc.`, rank: k + 1, category: categories[t].category,
    thesis: { text: `${t} sells the picks and shovels of a secular shift. Its filings show revenue compounding for five years. The moat is a data network that grows with use.`, sources: [edgarCite(t), webCite(t)] },
    scores: scores[t], price,
    market_cap: { value: 4e9, unit: 'USD', state: 'ok', source: 'price page', source_urls: [q1, q2], as_of: QUOTE, as_of_kind: 'quote_date' },
    range_52w: { low: { value: 31, unit: 'USD/share', state: 'ok', source: 'price page', source_url: q1, as_of: QUOTE, as_of_kind: 'quote_date' },
      high: { value: 61, unit: 'USD/share', state: 'ok', source: 'price page', source_url: q1, as_of: QUOTE, as_of_kind: 'quote_date' } },
    beta: { value: 1.2, unit: 'x', state: 'ok', source: 'price page', source_url: q2, as_of: QUOTE, as_of_kind: 'quote_date' },
    ratios: { pe: ratio(20 + k), pb: ratio(4), peg: ratio(1.5),
      roic: { value: 18, unit: '%', state: 'ok', source: 'derived', source_urls: [sec(t)], as_of: '2026-06-30', as_of_kind: 'period_end' },
      net_debt_ebitda: { value: 0.8, unit: 'x', state: 'ok', source: 'derived', source_urls: [sec(t)], as_of: '2026-09-30', as_of_kind: 'period_end' },
      rule_of_40: { value: 45, unit: '%', state: 'ok', source: 'derived', source_urls: [sec(t)], as_of: '2026-09-30', as_of_kind: 'period_end' },
      adv: { value: null, unit: 'USD', state: 'data_missing', source: 'derived', reason: 'volume page unavailable' } },
    financials: fy,
    risks: [{ text: 'Top customer is 18% of revenue.', ...edgarCite(t) }],
    catalysts: [{ text: 'Next-generation product ships in Q2.', window: '0-12m', ...webCite(t) }, { text: 'International expansion.', window: '1-3y', ...webCite(t, 'ft.com') }],
  };
};

const base = { run_date: RUN, generated_by: 'test/make-fixtures.mjs (synthetic)', sec_user_agent_used: true,
  rules_sha256: createHash('sha256').update(rulesBuf).digest('hex'),
  price_rule: 'official close, last trading day on or before run_date, two pages agreeing within 0.5% else data_missing', universe };
const good = { ...base, status: 'complete', steps: [step1, step2, step3, step4], picks: picksT.map(pick) };

// ---- thin funnel: Step 2 leaves 8 of 26, the run stops
const thin2 = s2(s2cutsFor(s1surv.slice(0, 18)));
const thin = { ...base, status: 'stopped', stop: { step: 2, reason: 'too few survivors', survivors: thin2.count_out }, steps: [step1, thin2], picks: [] };

mkdirSync(new URL('test/fixtures/', root), { recursive: true });
writeFileSync(new URL('test/fixtures/good-run.json', root), JSON.stringify(good, null, 2) + '\n');
writeFileSync(new URL('test/fixtures/thin-funnel.json', root), JSON.stringify(thin, null, 2) + '\n');
console.log(`wrote good-run.json (${good.picks.length} picks) and thin-funnel.json (stops at Step 2 with ${thin2.count_out})`);
