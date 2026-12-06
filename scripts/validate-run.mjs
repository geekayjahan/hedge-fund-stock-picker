// Mechanical checks on a run file against the spec (§1 Universe, Category, Cut, Not checked, Judgement rule, Pick, Run,
// Figure, Cited; §3 price and data reliability). The run-picks command calls this before writing runs/YYYY-MM-DD.json.
//
//   node scripts/validate-run.mjs <run.json> [--rules rules.json]
// Exit 0: valid complete run.  Exit 2: valid stopped record ("too few survivors").  Exit 1: problems (listed).

import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

export const CRITERIA = ['Narrative Authenticity', 'Management Credibility', 'Financial Quality', 'SEC Filing Consistency', 'Risk Transparency',
  'Business Model Durability', 'Management Excellence', 'Competitive Position', 'Growth Sustainability'];
const CATEGORY_TEST = { 'Biotech/Pharma': 'SIC 2834/2836/8731', 'AI-enhanced': 'AI revenue >20%', Growth: '3-year revenue CAGR >25%', Value: 'none met' };
const BIO_SIC = ['2834', '2836', '8731'];
const WINDOWS = ['0-12m', '1-3y', '3y+'];
const AS_OF_KINDS = ['period_end', 'quote_date', 'published', 'retrieved'];
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return null; } };
const isSec = (u) => /(^|\.)sec\.gov$/.test(host(u) || '');
const sentences = (s) => (String(s || '').match(/[^.!?]+[.!?]+(\s|$)/g) || []).length;

export function validateRun(run, rulesBuf) {
  const rulesFile = JSON.parse(rulesBuf);
  const rules = Object.fromEntries(rulesFile.rules.map((r) => [r.id, r]));
  const E = [];
  const err = (m) => E.push(m);
  const cite = (c, where, { needUrl = true } = {}) => {
    if (!c || typeof c !== 'object') return err(`${where}: no citation`);
    const links = [c.source_url, ...(c.source_urls || [])].filter(Boolean);
    if (needUrl && !links.length) err(`${where}: no source link`);
    if (!DATE.test(c.as_of || '')) err(`${where}: no as_of date`);
    else if (c.as_of > run.run_date) err(`${where}: as_of ${c.as_of} after run date`);
    if (!AS_OF_KINDS.includes(c.as_of_kind)) err(`${where}: as_of_kind "${c.as_of_kind}"`);
    for (const u of links) if (/yahoo\.com|yfinance/i.test(u)) err(`${where}: Yahoo Finance link ${u}`);
  };

  // ---- header
  if (!DATE.test(run.run_date || '')) err('run_date missing or not YYYY-MM-DD');
  const sha = createHash('sha256').update(rulesBuf).digest('hex');
  if (run.rules_sha256 !== sha) err(`rules_sha256 differs from rules.json (${sha.slice(0, 12)}…): a threshold or rule text changed during the run`);
  if (!['complete', 'stopped'].includes(run.status)) err(`status "${run.status}"`);

  // ---- universe
  const U = run.universe || [];
  const uniTickers = U.map((u) => u.ticker);
  if (U.length < 30 || U.length > 35) err(`Universe has ${U.length} stocks, want 30-35`);
  if (new Set(uniTickers).size !== U.length) err('duplicate ticker in Universe');
  for (const u of U) {
    if (!u.cik || !u.exchange || !u.sic) err(`Universe ${u.ticker}: cik, exchange and sic required`);
    if (u.has_10k !== true) err(`Universe ${u.ticker}: no 10-K in EDGAR submissions`);
  }
  const uni = Object.fromEntries(U.map((u) => [u.ticker, u]));

  // ---- steps and funnel
  const steps = run.steps || [];
  let prev = uniTickers;
  let stoppedAt = null;
  steps.forEach((s, i) => {
    const tag = `Step ${s.step}`;
    if (s.step !== i + 1) err(`steps out of order at index ${i}`);
    const cuts = s.cuts || [];
    const cutT = cuts.map((c) => c.ticker);
    if (s.count_in !== prev.length) err(`${tag}: count_in ${s.count_in} != previous count ${prev.length}`);
    if (s.count_out !== s.count_in - cuts.length) err(`${tag}: count_out ${s.count_out} != count_in ${s.count_in} - ${cuts.length} cuts`);
    const want = prev.filter((t) => !cutT.includes(t)).sort();
    const got = [...(s.survivors || [])].sort();
    if (JSON.stringify(want) !== JSON.stringify(got)) err(`${tag}: survivors are not previous survivors minus cuts`);
    for (const t of cutT) if (!prev.includes(t)) err(`${tag}: cut ${t} was not in this step`);
    if (new Set(cutT).size !== cutT.length) err(`${tag}: a stock is cut twice`);

    for (const c of cuts) {
      const where = `${tag} cut ${c.ticker}`;
      if (!c.reason || sentences(c.reason) !== 1) err(`${where}: reason must be one sentence`);
      if (c.rule_id === '3-RANK') {
        if (s.step !== 3) err(`${where}: 3-RANK outside Step 3`);
        if (typeof c.mean_score !== 'number') err(`${where}: 3-RANK cut without mean_score`);
        continue;
      }
      const r = rules[c.rule_id];
      if (!r) { err(`${where}: rule id ${c.rule_id} not in rules.json`); continue; }
      if (r.step !== s.step) err(`${where}: rule ${c.rule_id} belongs to step ${r.step}`);
      cite(c.source, `${where} source`);
      const st = s.rule_states?.[c.ticker]?.[c.rule_id];
      if (st && st.state !== 'fail') err(`${where}: rule state is "${st.state}", only fail cuts`);
      // spec §1 Cut: with several failures, an exclusion rule (block EXCLUDE…: recent IPO or SPAC, AI pivot, meme) is cited first
      const failedExcl = Object.entries(s.rule_states?.[c.ticker] || {})
        .filter(([id, x]) => x.state === 'fail' && /^EXCLUDE/.test(rules[id]?.block || '')).map(([id]) => id);
      if (failedExcl.length && !failedExcl.includes(c.rule_id)) err(`${where}: cites ${c.rule_id} although exclusion rule ${failedExcl.join(', ')} failed; the cut must cite the exclusion rule`);
      if (r.or_branches) {
        const fb = c.failed_branches || [];
        if (fb.length !== r.or_branches.length) err(`${where}: OR rule needs every branch result (${fb.length}/${r.or_branches.length})`);
        if (fb.some((b) => b.result !== 'fail')) err(`${where}: cut on OR rule ${c.rule_id} although a branch did not fail`);
      }
      if (s.step === 1) {
        const cat = s.categories?.[c.ticker]?.category;
        if (r.category !== 'shared' && r.category !== cat) err(`${where}: ${c.rule_id} is a ${r.category} rule, stock is ${cat}`);
      }
    }

    // rule states
    for (const [t, states] of Object.entries(s.rule_states || {})) {
      const cat = steps[0]?.categories?.[t]?.category;
      for (const [id, st] of Object.entries(states)) {
        const where = `${tag} ${t} ${id}`;
        const r = rules[id];
        if (!r) { err(`${where}: rule id not in rules.json`); continue; }
        if (!['pass', 'fail', 'not_checked', 'data_missing'].includes(st.state)) err(`${where}: state "${st.state}"`);
        if (st.state === 'fail' && !cutT.includes(t)) err(`${where}: failed but stock not cut`);
        if (r.category !== 'shared' && cat && r.category !== cat) err(`${where}: ${r.category} rule applied to a ${cat} stock`);
        if (r.data_needed === 'none' && st.state !== 'not_checked') err(`${where}: data_needed none must show not_checked`);
        if (id === '1b-VF-PEG' && cat === 'Biotech/Pharma' && st.state !== 'not_checked') err(`${where}: PEG is not checked for Biotech/Pharma`);
        if (r.kind === 'judgement') {
          if (st.state === 'fail') cite(st.source, `${where} judgement fail`);
          if (st.state === 'pass' && !st.source && !(st.reason === 'no evidence of failure found' && st.query))
            err(`${where}: judgement pass needs a source or "no evidence of failure found" with its query`);
        }
        if (r.or_branches && st.state === 'fail' && (st.branches || []).some((b) => b.result === 'pass')) err(`${where}: OR rule fails although a branch passed`);
      }
    }

    // Step 1 categories
    if (s.step === 1) {
      for (const t of prev) {
        const c = s.categories?.[t];
        if (!c || !CATEGORY_TEST[c.category]) { err(`Step 1 ${t}: missing or unknown category`); continue; }
        if (c.test_met !== CATEGORY_TEST[c.category]) err(`Step 1 ${t}: test_met "${c.test_met}" does not match ${c.category}`);
        const bio = BIO_SIC.includes(String(uni[t]?.sic));
        if (bio !== (c.category === 'Biotech/Pharma')) err(`Step 1 ${t}: SIC ${uni[t]?.sic} means the first test met is ${bio ? 'Biotech/Pharma' : 'not Biotech/Pharma'}`);
        if (c.category !== 'Biotech/Pharma') cite(c.evidence, `Step 1 ${t} category evidence`);
      }
    }

    // Step 3 exclusions, scores, ranking
    if (s.step === 3) {
      const excl = cuts.filter((c) => c.rule_id !== '3-RANK').map((c) => c.ticker);
      const scored = prev.filter((t) => !excl.includes(t));
      if (scored.length < 10 && run.status === 'complete') err(`too few survivors: ${scored.length} after Step 3 exclusions, the run must stop`);
      const sc = s.scores || {};
      const rows = scored.map((t) => {
        const x = sc[t];
        if (!x) { err(`Step 3 ${t}: no scores`); return null; }
        const names = (x.criteria || []).map((c) => c.name);
        if (JSON.stringify(names) !== JSON.stringify(CRITERIA)) err(`Step 3 ${t}: criteria must be the nine named in prompt 3, in order`);
        for (const c of x.criteria || []) {
          if (!Number.isInteger(c.score) || c.score < 1 || c.score > 10) err(`Step 3 ${t} ${c.name}: score ${c.score} not 1-10`);
          if (sentences(c.sentence) !== 1) err(`Step 3 ${t} ${c.name}: needs one sentence`);
          if (c.source) cite(c.source, `Step 3 ${t} ${c.name}`);
        }
        const mean = (x.criteria || []).reduce((a, c) => a + c.score, 0) / 9;
        if (Math.abs(mean - x.mean) > 0.005) err(`Step 3 ${t}: mean ${x.mean} != ${mean.toFixed(3)}`);
        return { t, mean, fq: x.criteria?.find((c) => c.name === 'Financial Quality')?.score ?? 0, rank: x.rank };
      }).filter(Boolean);
      rows.sort((a, b) => b.mean - a.mean || b.fq - a.fq || a.t.localeCompare(b.t));
      rows.forEach((r, k) => {
        if (r.rank !== k + 1) err(`Step 3 ${r.t}: rank ${r.rank}, tie order (mean, Financial Quality, ticker) gives ${k + 1}`);
        const rankCut = cuts.find((c) => c.ticker === r.t && c.rule_id === '3-RANK');
        if (k < 15 && rankCut) err(`Step 3 ${r.t}: ranked ${k + 1} but cut 3-RANK`);
        if (k >= 15 && !rankCut) err(`Step 3 ${r.t}: ranked ${k + 1} but not cut 3-RANK`);
        if (rankCut && Math.abs(rankCut.mean_score - r.mean) > 0.005) err(`Step 3 ${r.t}: 3-RANK mean_score ${rankCut.mean_score} != ${r.mean.toFixed(3)}`);
      });
    }
    if (s.step === 2 && s.count_out < 10 && run.status === 'complete') err(`too few survivors: ${s.count_out} after Step 2, the run must stop`);
    if (s.step === 4 && cuts.length) err('Step 4 makes pick-page content only; it cuts nothing');
    prev = s.survivors || [];
    if (run.status === 'stopped' && run.stop?.step === s.step) stoppedAt = s;
  });

  // ---- stopped record
  if (run.status === 'stopped') {
    if (run.stop?.reason !== 'too few survivors') err('stopped run must give reason "too few survivors"');
    const s = stoppedAt;
    if (!s || ![2, 3].includes(run.stop.step)) err('stop.step must be 2 or 3 and match a step');
    else {
      const left = s.step === 3 ? s.count_in - (s.cuts || []).filter((c) => c.rule_id !== '3-RANK').length : s.count_out;
      if (left >= 10) err(`stopped with ${left} survivors; stopping needs fewer than 10`);
      if (run.stop.survivors !== left) err(`stop.survivors ${run.stop.survivors} != ${left}`);
    }
    if ((run.picks || []).length) err('stopped run has picks');
    if (steps.at(-1) !== s) err('steps continue after the stop');
    return E;
  }

  // ---- picks
  const P = run.picks || [];
  if (P.length < 10 || P.length > 15) err(`${P.length} picks, want 10-15`);
  const s3 = steps.find((s) => s.step === 3), s4 = steps.find((s) => s.step === 4);
  if (steps.length !== 4) err(`complete run has ${steps.length} steps, want 4`);
  const pickT = P.map((p) => p.ticker).sort();
  if (s3 && JSON.stringify(pickT) !== JSON.stringify([...s3.survivors].sort())) err('picks are not the Step 3 survivors');
  if (s4 && JSON.stringify(pickT) !== JSON.stringify([...s4.survivors].sort())) err('picks are not the Step 4 survivors');
  for (const p of P) {
    const w = `pick ${p.ticker}`;
    if (p.category !== steps[0]?.categories?.[p.ticker]?.category) err(`${w}: category differs from Step 1`);
    if (s3?.scores?.[p.ticker]?.rank !== p.rank) err(`${w}: rank differs from Step 3`);
    const n = sentences(p.thesis?.text);
    if (n < 2 || n > 3) err(`${w}: thesis has ${n} sentences, want 2-3`);
    if (!(p.thesis?.sources || []).length) err(`${w}: thesis uncited`);
    (p.thesis?.sources || []).forEach((c, k) => cite(c, `${w} thesis source ${k}`));
    if (JSON.stringify(p.scores) !== JSON.stringify(s3?.scores?.[p.ticker])) err(`${w}: scores differ from Step 3`);
    // price: two pages, different domains, within 0.5%
    const pr = p.price || {};
    if (pr.state === 'ok') {
      const [a, b] = pr.values_seen || [];
      if ((pr.source_urls || []).length !== 2) err(`${w} price: needs exactly two source pages`);
      else if (host(pr.source_urls[0]) === host(pr.source_urls[1])) err(`${w} price: both pages on one domain`);
      if (!(a > 0 && b > 0) || Math.abs(a - b) / Math.min(a, b) > 0.005) err(`${w} price: pages differ by more than 0.5% (${a} vs ${b})`);
      if (pr.value !== a && pr.value !== b) err(`${w} price: value is neither page's close`);
      if (pr.as_of_kind !== 'quote_date') err(`${w} price: as_of_kind must be quote_date`);
      cite(pr, `${w} price`);
    } else if (pr.state === 'data_missing') { if (pr.value !== null) err(`${w} price: data_missing must have value null`); }
    else err(`${w} price: state "${pr.state}"`);
    // financials: five 10-K fiscal years, sec.gov
    const fy = p.financials || [];
    if (fy.length !== 5) err(`${w}: ${fy.length} fiscal years of financials, want 5`);
    for (const f of fy) {
      if (!isSec(f.filing_url)) err(`${w} FY${f.fy}: filing_url not sec.gov`);
      if (!(f.filed < run.run_date)) err(`${w} FY${f.fy}: filed ${f.filed} not before run date`);
    }
    // every figure cited; statement figures on sec.gov; derived ratios carry EDGAR + price links
    const walk = (o, path) => {
      if (!o || typeof o !== 'object') return;
      if (Array.isArray(o)) return o.forEach((x, k) => walk(x, `${path}[${k}]`));
      if ('value' in o && 'state' in o) {
        if (o.state === 'ok') {
          if (typeof o.value !== 'number') err(`${path}: ok figure without a number`);
          cite(o, path);
          if (o.source === 'EDGAR' && ![o.source_url, ...(o.source_urls || [])].filter(Boolean).every(isSec)) err(`${path}: statement figure not linked to sec.gov`);
          if (o.source === 'derived' && /ratios\./.test(path) && o.inputs?.price) {
            const l = o.source_urls || [];
            if (!l.some(isSec) || !l.some((u) => !isSec(u))) err(`${path}: derived ratio must show both EDGAR and price links`);
          }
        } else if (o.state === 'data_missing') { if (o.value !== null) err(`${path}: data_missing must have value null`); }
        else err(`${path}: state "${o.state}"`);
      }
      for (const [k, v] of Object.entries(o)) if (k !== 'scores') walk(v, `${path}.${k}`);
    };
    walk({ market_cap: p.market_cap, range_52w: p.range_52w, beta: p.beta, ratios: p.ratios, financials: p.financials }, w);
    for (const [k, r] of (p.risks || []).entries()) cite(r, `${w} risk ${k}`);
    if (!(p.risks || []).length) err(`${w}: no risks`);
    if (!(p.catalysts || []).length) err(`${w}: no catalysts`);
    for (const [k, c] of (p.catalysts || []).entries()) {
      if (!WINDOWS.includes(c.window)) err(`${w} catalyst ${k}: window "${c.window}"`);
      cite(c, `${w} catalyst ${k}`);
    }
  }
  return E;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const args = process.argv.slice(2);
  const file = args.find((a) => !a.startsWith('--'));
  const i = args.indexOf('--rules');
  const rulesPath = i >= 0 ? args[i + 1] : fileURLToPath(new URL('../rules.json', import.meta.url));
  if (!file) { console.error('usage: node scripts/validate-run.mjs <run.json> [--rules rules.json]'); process.exit(1); }
  const run = JSON.parse(readFileSync(file, 'utf8'));
  const errors = validateRun(run, readFileSync(rulesPath));
  if (errors.length) { console.error(`FAIL ${file}: ${errors.length} problem(s)\n- ${errors.join('\n- ')}`); process.exit(1); }
  if (run.status === 'stopped') { console.log(`STOPPED ${file}: too few survivors (${run.stop.survivors} after Step ${run.stop.step}); thresholds equal rules.json`); process.exit(2); }
  console.log(`PASS ${file}: Universe ${run.universe.length}, ${run.steps.map((s) => `Step ${s.step} ${s.count_in}->${s.count_out}`).join(', ')}, ${run.picks.length} picks`);
}
