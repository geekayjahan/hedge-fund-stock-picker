// F2 check: rules.json against hedge-fund-stock-picker-logic.md (spec §1 Rule, Category; E3, E17, E22).
// Run from the repo root: node checks/f2-rules.mjs
import { readFileSync } from 'node:fs';

const dir = new URL('../', import.meta.url);
const md = readFileSync(new URL('hedge-fund-stock-picker-logic.md', dir), 'utf8');
const { rules } = JSON.parse(readFileSync(new URL('rules.json', dir), 'utf8'));
const errors = [];
const fail = (m) => errors.push(m);

const KINDS = ['threshold', 'judgement'];
const DATA = ['EDGAR', 'price page', 'web search', 'none'];
const CATS = ['Biotech/Pharma', 'AI-enhanced', 'Growth', 'Value', 'shared'];
const words = (s) => s.trim().split(/\s+/).filter(Boolean).length;

const ids = new Set();
for (const r of rules) {
  for (const k of ['id', 'step', 'block', 'category', 'text', 'plain', 'kind', 'data_needed'])
    if (r[k] === undefined || r[k] === '') fail(`${r.id}: missing ${k}`);
  if (ids.has(r.id)) fail(`duplicate id ${r.id}`);
  ids.add(r.id);
  if (r.id === '3-RANK') fail('3-RANK is reserved for rank cuts');
  if (![1, 2, 3].includes(r.step)) fail(`${r.id}: step ${r.step}`);
  if (!KINDS.includes(r.kind)) fail(`${r.id}: kind ${r.kind}`);
  if (!DATA.includes(r.data_needed)) fail(`${r.id}: data_needed ${r.data_needed}`);
  if (!CATS.includes(r.category)) fail(`${r.id}: category ${r.category}`);
  if (words(r.plain) > 20) fail(`${r.id}: plain has ${words(r.plain)} words`);
  const verbatim = [['block', r.block], ['text', r.text], ...(r.folds || []).map((f) => ['fold', f]),
    ...(r.or_branches || []).map((b) => ['branch', b.text])];
  for (const [what, s] of verbatim) if (!md.includes(s)) fail(`${r.id}: ${what} not verbatim: "${s}"`);
  for (const b of r.or_branches || []) {
    if (!r.text.includes(b.text)) fail(`${r.id}: branch "${b.text}" not inside rule text`);
    if (!DATA.includes(b.data_needed)) fail(`${r.id}: branch data_needed ${b.data_needed}`);
  }
  if (r.or_branches && r.or_branches.length < 2) fail(`${r.id}: OR rule needs 2+ branches`);
}

// PEG thresholds per spec §1 Category
const peg = rules.find((r) => r.id === '1b-VF-PEG')?.thresholds_by_category || {};
const want = { Growth: 2.0, 'AI-enhanced': 2.0, Value: 1.0, 'Biotech/Pharma': 'not_checked' };
for (const [k, v] of Object.entries(want)) if (peg[k] !== v) fail(`PEG ${k}: ${peg[k]} != ${v}`);

// Coverage: every bullet line in the named blocks maps to a rule text, branch or documented fold.
const lines = md.split('\n');
const covers = rules.flatMap((r) => [r.text, ...(r.folds || []), ...(r.or_branches || []).map((b) => b.text)]);
const block = (header, { skipBlankFirst = false, keep = () => true } = {}) => {
  let i = lines.findIndex((l) => l.includes(header));
  if (i < 0) { fail(`block not found: ${header}`); return []; }
  i++;
  if (skipBlankFirst && !lines[i].trim()) i++;
  const out = [];
  for (; i < lines.length && lines[i].trim() && !/^[A-Z][A-Z -]+:\s*$/.test(lines[i].trim()); i++) out.push(lines[i]);
  return out.filter(keep);
};
const blocks = {
  'VALUE STOCKS': block('1. **VALUE STOCKS:**'),
  'GROWTH STOCKS': block('2. **GROWTH STOCKS:**'),
  'BIOTECH/PHARMA': block('3. **BIOTECH/PHARMA:**'),
  'AI-ENHANCED SECTORS': block('4. **AI-ENHANCED SECTORS:**'),
  'PROVEN TRACK RECORD REQUIREMENTS': block('**PROVEN TRACK RECORD REQUIREMENTS:**'),
  'VALUATION FRAMEWORK': block('**VALUATION FRAMEWORK:**'),
  'LIQUIDITY REQUIREMENTS': block('**LIQUIDITY REQUIREMENTS:**'),
  'EXCLUDE RECENT HYPE CATEGORIES': block('**EXCLUDE RECENT HYPE CATEGORIES:**'),
  'SOCIAL SENTIMENT (exclusions only)': block('SOCIAL SENTIMENT TRACKING WITH SEC CROSS-CHECK', { skipBlankFirst: true, keep: (l) => /exclude/i.test(l) }),
  'ANTI-HYPE FILTERS': block('ANTI-HYPE FILTERS:', { skipBlankFirst: true }),
  'EXCLUDE SHORT-TERM PHENOMENA': block('EXCLUDE SHORT-TERM PHENOMENA:'),
  'ALLOW (prompt 3)': block('ALLOW (Strategic Efficiency Measures', { skipBlankFirst: true }),
};
let bullets = 0;
for (const [name, ls] of Object.entries(blocks)) {
  if (!ls.length) fail(`block ${name} has no bullets`);
  for (const l of ls) {
    bullets++;
    if (!covers.some((c) => l.includes(c.trim()))) fail(`uncovered bullet in ${name}: "${l.trim()}"`);
  }
}
if (blocks['SOCIAL SENTIMENT (exclusions only)'].length !== 2) fail('prompt 2 social-sentiment block should give exactly two exclusions');

if (errors.length) { console.error(`FAIL ${errors.length} problem(s)\n- ` + errors.join('\n- ')); process.exit(1); }
console.log(`PASS ${rules.length} rules, ${ids.size} unique ids, ${bullets} bullets in ${Object.keys(blocks).length} blocks covered; all text verbatim; all plain <= 20 words`);
