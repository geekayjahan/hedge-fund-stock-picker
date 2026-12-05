// F3 check: EDGAR helpers return cited facts equal to raw companyfacts, ratios reproduce hand-computed P/E and PEG,
// every request carries the User-Agent, and the User-Agent value never appears in output.
// Run from the repo root (needs network to sec.gov): node checks/f3-edgar.mjs [TICKER ...]
// Behind an HTTPS proxy, run with NODE_USE_ENV_PROXY=1.
const realFetch = globalThis.fetch;
let sent = 0, withoutUA = 0;
globalThis.fetch = (url, opts = {}) => { sent++; if (!opts.headers?.['User-Agent']) withoutUA++; return realFetch(url, opts); };

const { financials, profile, companyFacts } = await import('../scripts/edgar.mjs');
const R = await import('../scripts/ratios.mjs');
const { readFileSync } = await import('node:fs');
const ua = (readFileSync(new URL('../.env', import.meta.url), 'utf8').match(/SEC_USER_AGENT\s*=\s*(.*)/) || [])[1]?.trim();

const tickers = process.argv.slice(2).length ? process.argv.slice(2) : ['AAPL', 'PLAB'];
const RUN = '2026-12-05';
const errors = [];
const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
let compared = 0;

for (const t of tickers) {
  const fin = await financials(t, RUN);
  if (fin.state !== 'ok') { errors.push(`${t}: ${fin.reason}`); continue; }
  const raw = (await companyFacts(fin.cik)).facts; // cached raw companyfacts JSON
  // 1. five FY revenue values equal the companyfacts row for the same period and filing
  if (fin.financials.length !== 5) errors.push(`${t}: ${fin.financials.length} fiscal years, want 5`);
  for (const f of [...fin.financials.map((x) => x.revenue), ...fin.ttm_inputs.revenue_q.filter((q) => !q.derived_from_ytd)]) {
    const [tax, name] = f.concept.split(':');
    const row = raw[tax][name].units[f.unit].find((r) => r.end === f.period_end && r.start === f.period_start && r.filed === f.filed);
    if (!row || row.val !== f.value) errors.push(`${t} ${f.concept} ${f.period_end}: helper ${f.value} vs companyfacts ${row?.val}`);
    if (!/^https:\/\/www\.sec\.gov\/Archives\//.test(f.source_url) || !f.as_of || f.as_of_kind !== 'period_end') errors.push(`${t} ${f.period_end}: citation incomplete`);
    if (f.filed >= RUN) errors.push(`${t} ${f.period_end}: filed ${f.filed} not before run date`);
    compared++;
  }
  // 2. hand-computed P/E and PEG from raw rows
  const price = R.twoSourcePrice([100, 100.2], ['https://a.example/q', 'https://b.example/q'], '2026-12-04');
  const r = R.ratiosFor(fin, price, null);
  const q = fin.ttm_inputs.eps_diluted_q.slice(-4).map((x) => x.value);
  const handTtm = q.reduce((s, v) => s + v, 0);
  const eps = fin.annual_series.eps_diluted.map((x) => x.value);
  const handCagr = (eps.at(-1) / eps.at(-4)) ** (1 / 3) - 1;
  if (handTtm > 0) {
    if (!near(r.pe.value, 100 / handTtm, 1e-6)) errors.push(`${t}: P/E ${r.pe.value} vs hand ${100 / handTtm}`);
    if (handCagr > 0 && !near(r.peg.value, 100 / handTtm / (handCagr * 100), 1e-6)) errors.push(`${t}: PEG ${r.peg.value} vs hand`);
  } else if (r.pe.state !== 'data_missing') errors.push(`${t}: negative EPS should give P/E data_missing`);
  const p = await profile(t, RUN);
  console.log(`${t} (${p.exchange}, SIC ${p.sic}): FY ${fin.financials.map((f) => `${f.fy}=${(f.revenue.value / 1e9).toFixed(2)}B`).join(' ')}; ` +
    `TTM EPS ${r.ttm_eps.value}; P/E@100 ${r.pe.value?.toFixed(3) ?? r.pe.reason}; PEG ${r.peg.value?.toFixed(3) ?? r.peg.reason}; ` +
    `latest 10-Q ${p.latest_10q.filed}; first filing ${p.first_filing.filed}; ND/EBITDA ${r.net_debt_ebitda.value?.toFixed(2) ?? r.net_debt_ebitda.reason}`);
  if (ua && JSON.stringify(fin).includes(ua)) errors.push(`${t}: User-Agent value leaked into output`);
}
// 3. price rule
if (R.twoSourcePrice([100, 100.6], ['https://a.example', 'https://b.example'], RUN).state !== 'data_missing') errors.push('0.6% gap should be data_missing');
if (R.twoSourcePrice([100, 100.4], ['https://a.example', 'https://www.a.example/x'], RUN).state !== 'data_missing') errors.push('same domain should be data_missing');
if (R.twoSourcePrice([100, 100.4], ['https://a.example', 'https://b.example'], RUN).state !== 'ok') errors.push('0.4% gap should be ok');
if (withoutUA) errors.push(`${withoutUA} of ${sent} requests lacked User-Agent`);

if (errors.length) { console.error(`FAIL\n- ${errors.join('\n- ')}`); process.exit(1); }
console.log(`PASS ${compared} EDGAR figures equal companyfacts; P/E and PEG match hand computation; ${sent} requests all with User-Agent; price rule ok`);
