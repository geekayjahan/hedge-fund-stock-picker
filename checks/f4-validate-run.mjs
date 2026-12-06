// F4 check: validate-run.mjs passes the synthetic good run, reports the thin funnel as "too few survivors" with
// thresholds equal to rules.json, and flags each listed defect when it is injected into the good run.
// Run from the repo root: node checks/f4-validate-run.mjs
import { readFileSync } from 'node:fs';
import { validateRun } from '../scripts/validate-run.mjs';

const app = new URL('../', import.meta.url);
const rulesBuf = readFileSync(new URL('rules.json', app));
const load = (f) => JSON.parse(readFileSync(new URL(`test/fixtures/${f}`, app), 'utf8'));
const errors = [];
const good = validateRun(load('good-run.json'), rulesBuf);
if (good.length) errors.push(`good run should pass:\n  ${good.join('\n  ')}`);
const thin = load('thin-funnel.json');
const thinE = validateRun(thin, rulesBuf);
if (thinE.length || thin.stop?.reason !== 'too few survivors') errors.push(`thin funnel should be a valid "too few survivors" stop: ${thinE.join('; ')}`);

const cases = {
  'unreconciled funnel count': [(r) => { r.steps[1].count_out += 1; }, /count_out/],
  'cut rule id absent from rules.json': [(r) => { r.steps[0].cuts[0].rule_id = '1b-NOPE'; }, /not in rules\.json/],
  'cut missing source': [(r) => { delete r.steps[0].cuts[1].source; }, /no citation/],
  'cut missing reason': [(r) => { r.steps[0].cuts[1].reason = ''; }, /one sentence/],
  'OR cut with a passing branch': [(r) => { r.steps[0].cuts.find((c) => c.failed_branches).failed_branches[0].result = 'pass'; }, /branch did not fail/],
  'wrong tie order': [(r) => { const s = r.steps[2].scores; const [a, b] = Object.keys(s).filter((t) => [15, 16].includes(s[t].rank)); [s[a].rank, s[b].rank] = [s[b].rank, s[a].rank]; }, /tie order/],
  'picks outside 10-15': [(r) => { r.picks = r.picks.slice(0, 9); }, /picks, want 10-15/],
  'missing category': [(r) => { delete r.steps[0].categories.SYN01; }, /missing or unknown category/],
  'wrong test met': [(r) => { r.steps[0].categories.SYN07.test_met = 'AI revenue >20%'; }, /test_met/],
  'price pages 1% apart': [(r) => { r.picks[0].price.values_seen = [r.picks[0].price.value, r.picks[0].price.value * 1.01]; }, /more than 0\.5%/],
  'price pages on one domain': [(r) => { r.picks[0].price.source_urls[1] = 'https://www.nasdaq.com/x'; }, /one domain/],
  'statement figure not on sec.gov': [(r) => { r.picks[0].financials[0].revenue.source_url = 'https://finance.yahoo.com/quote/X'; }, /Yahoo|sec\.gov/],
  'figure without as_of': [(r) => { delete r.picks[0].beta.as_of; }, /no as_of/],
  'judgement pass without query': [(r) => { delete r.steps[0].rule_states.SYN01['1b-HYPE-MEME'].query; }, /no evidence of failure found/],
  'cut on a data_missing rule': [(r) => { r.steps[0].rule_states.SYN12['1b-GRO-REVG'].state = 'data_missing'; }, /only fail cuts/],
  'PEG checked for Biotech/Pharma': [(r) => { r.steps[0].rule_states.SYN01['1b-VF-PEG'].state = 'pass'; }, /not checked for Biotech/],
  '3-RANK without mean score': [(r) => { delete r.steps[2].cuts.find((c) => c.rule_id === '3-RANK').mean_score; }, /without mean_score/],
  'category rule on wrong category': [(r) => { r.steps[0].cuts[3].rule_id = '1b-VAL-PE'; }, /Value rule, stock is Growth/],
  'derived ratio without EDGAR link': [(r) => { r.picks[0].ratios.pe.source_urls = [r.picks[0].price.source_urls[0]]; }, /both EDGAR and price links/],
  'thesis of one sentence': [(r) => { r.picks[0].thesis.text = 'One sentence only.'; }, /thesis has 1 sentences/],
  'catalyst without window': [(r) => { r.picks[0].catalysts[0].window = 'soon'; }, /window/],
};
for (const [name, [mutate, expect]] of Object.entries(cases)) {
  const r = load('good-run.json');
  mutate(r);
  const e = validateRun(r, rulesBuf);
  if (!e.some((m) => expect.test(m))) errors.push(`not flagged: ${name} (got: ${e.slice(0, 3).join('; ') || 'no errors'})`);
}
// thin funnel marked complete must be rejected; a changed rules.json must be caught
const t2 = load('thin-funnel.json'); t2.status = 'complete';
if (!validateRun(t2, rulesBuf).some((m) => /too few survivors/.test(m))) errors.push('complete run with 8 after Step 2 not flagged');
const changed = Buffer.from(rulesBuf.toString().replace('"P/E <20"', '"P/E <25"'));
if (!validateRun(load('thin-funnel.json'), changed).some((m) => /rules_sha256/.test(m))) errors.push('changed threshold not flagged');

if (errors.length) { console.error(`FAIL\n- ${errors.join('\n- ')}`); process.exit(1); }
console.log(`PASS good run valid; thin funnel stops with "too few survivors" and unchanged thresholds; ${Object.keys(cases).length + 2} injected defects all flagged`);
