// Quick check (F11 static, mobile and secrets verification): every eval row a script can grade, run against the built out/ site, the newest run file and the repo.
// Run after `npm run build`, from the repo root:
//
//   node checks/quick.mjs                 # all script-gradable checks
//   node checks/quick.mjs --rebuild-stale # also rebuilds with the clock 31 days ahead (E30), then rebuilds normally
//
// Prints one PASS/FAIL/SKIP line per check id with brief evidence, then a summary. Exit 1 when any check fails.
// Secret values are never printed: a secret finding names the file or commit and the pattern only.

import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { execSync, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { join, extname, relative } from 'node:path';
import { pathToFileURL } from 'node:url';
import { validateRun } from '../scripts/validate-run.mjs';

const ROOT = new URL('../', import.meta.url).pathname;
const OUT = join(ROOT, 'out');
const args = new Set(process.argv.slice(2));
const results = [];
const report = (id, status, evidence) => {
  results.push({ id, status, evidence });
  console.log(`${status.padEnd(4)} ${id.padEnd(5)} ${evidence}`);
};
const check = (id, problems, okText, max = 4) =>
  report(id, problems.length ? 'FAIL' : 'PASS', problems.length ? `${problems.length} problem(s): ${problems.slice(0, max).join(' | ')}` : okText);
const sh = (cmd) => execSync(cmd, { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'pipe'] });

const require = createRequire(import.meta.url);
// Headless browser: playwright, pinned in devDependencies (F11); the global copy is a fallback only.
let pwVersion = null;
const loadPlaywright = () => {
  for (const p of ['playwright', '/opt/node-tools/node_modules/playwright', '/opt/node22/lib/node_modules/playwright']) {
    try { const m = require(p); try { pwVersion = require(`${p}/package.json`).version; } catch { /* unknown */ } return m; } catch { /* try next */ }
  }
  return null;
};

// ---------- inputs
const runFiles = readdirSync(join(ROOT, 'runs')).filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort();
const newestFile = runFiles.at(-1);
const rulesBuf = readFileSync(join(ROOT, 'rules.json'));
const rules = JSON.parse(rulesBuf).rules;
const run = JSON.parse(readFileSync(join(ROOT, 'runs', newestFile), 'utf8'));
const logicMd = readFileSync(join(ROOT, 'hedge-fund-stock-picker-logic.md'), 'utf8');
const norm = (s) => String(s).replace(/\s+/g, ' ').trim();

const walk = (dir) => readdirSync(dir).flatMap((f) => {
  const p = join(dir, f);
  return statSync(p).isDirectory() ? walk(p) : [p];
});
const haveOut = existsSync(join(OUT, 'index.html'));
const outFiles = haveOut ? walk(OUT) : [];
const htmlFiles = outFiles.filter((f) => f.endsWith('.html') && !/\/(404|_not-found)/.test(f));
const routes = htmlFiles.map((f) => '/' + relative(OUT, f).replace(/index\.html$/, '').replace(/\.html$/, '/')).sort();
const pickRoutes = routes.filter((r) => r.startsWith('/pick/'));
const stepRoutes = routes.filter((r) => /^\/step\/\d\/$/.test(r));
const stockStepRoutes = routes.filter((r) => /^\/step\/\d\/[^/]+\/$/.test(r));

console.log(`quick check · run ${newestFile} · ${routes.length} exported page(s)\n`);

// ---------- run-file checks (validate-run.mjs, bucketed by eval id)
const vErr = validateRun(run, rulesBuf);
const bucket = (re) => vErr.filter((e) => re.test(e));
const claimed = new Set();
const take = (re) => { const b = bucket(re); b.forEach((e) => claimed.add(e)); return b; };

{
  const p = take(/count_in|count_out|survivors are not|Universe has|was not in this step|cut twice/);
  check('E2', p, `Universe ${run.universe.length}; ${run.steps.map((s) => `Step ${s.step} ${s.count_in}-${s.cuts.length}=${s.count_out}`).join(', ')}`);
}
{
  const p = take(/cut .*(rule id|one sentence|3-RANK|no citation|no source link)|^Step \d cut/);
  const n = run.steps.reduce((a, s) => a + s.cuts.length, 0);
  check('E3', p, `${n} cuts, each with a rules.json id, one-sentence reason and a source`);
}
check('E4', take(/picks, want 10-15|too few survivors/), `${run.picks.length} picks`);
{
  const p = take(/not_checked|data_missing|only fail cuts/);
  const states = {};
  for (const s of run.steps) for (const t of Object.values(s.rule_states || {})) for (const r of Object.values(t)) states[r.state] = (states[r.state] || 0) + 1;
  // A not_checked / data_missing rule never appears as a cut
  for (const s of run.steps) for (const c of s.cuts) {
    const st = s.rule_states?.[c.ticker]?.[c.rule_id]?.state;
    if (st === 'not_checked' || st === 'data_missing') p.push(`${c.ticker} cut on ${c.rule_id} in state ${st}`);
  }
  check('E10', p, `rule states in run: ${Object.entries(states).map(([k, v]) => `${k} ${v}`).join(', ')}; none cuts`);
}
{
  const p = [];
  const s1 = run.steps[0];
  for (const [t, rs] of Object.entries(s1.rule_states || {})) {
    for (const id of ['1b-HYPE-IPO', '1b-HYPE-MEME']) {
      const st = rs[id];
      if (!st) { if (id === '1b-HYPE-IPO' || !s1.cuts.some((c) => c.ticker === t)) p.push(`${t}: ${id} has no state`); continue; }
      if (st.state === 'fail') {
        const cut = s1.cuts.find((c) => c.ticker === t);
        if (!cut) p.push(`${t}: ${id} failed but not cut`);
        else if (cut.rule_id !== id) p.push(`${t}: ${id} failed but the cut cites ${cut.rule_id}`);
        else if (!cut.source?.source_url) p.push(`${t}: hype cut without a source`);
      }
    }
  }
  const ipoCuts = s1.cuts.filter((c) => c.rule_id.startsWith('1b-HYPE')).length;
  check('E11', p, `1b-HYPE-IPO has a state for every Universe stock and 1b-HYPE-MEME for every survivor; ${ipoCuts} hype cut(s), each cited`);
}
check('E19', take(/category|test_met|SIC/), `every Step 1 stock has one category and the first test met`);
check('E20', take(/judgement/), `every judgement pass cites a source or logs "no evidence of failure found" with its query`);
check('E22', take(/OR rule|branch/), `no cut on an OR rule with a passing branch`);
check('E23', take(/tie order|rank|mean /), `ranks follow mean, then Financial Quality, then ticker`);
check('E24', take(/Universe .*(cik|10-K)|duplicate ticker/), `${run.universe.length} Universe stocks, each with exchange, CIK and a 10-K`);
{
  const p = take(/price/);
  check('E27', p, `every ok price cites two pages on different domains within 0.5%; others show data_missing`);
}
check('E28', take(/sec\.gov|Yahoo|filing_url/), `every statement figure links to sec.gov; no Yahoo Finance link`);
{
  // E18 thin funnel fixture
  const thin = JSON.parse(readFileSync(join(ROOT, 'test/fixtures/thin-funnel.json'), 'utf8'));
  const e = validateRun(thin, rulesBuf);
  const p = [...e];
  if (thin.stop?.reason !== 'too few survivors') p.push('fixture does not stop with "too few survivors"');
  check('E18', p, 'thin-funnel fixture is a valid "too few survivors" stop with rules_sha256 equal to rules.json');
}
{
  // E25: P/E = cited price ÷ TTM diluted EPS (sum of four quarters) within 1%
  const p = [];
  let n = 0;
  for (const k of run.picks) {
    const pe = k.ratios?.pe;
    if (!pe || pe.state !== 'ok') continue;
    const price = pe.inputs?.price?.value;
    const ttm = pe.inputs?.ttm_eps;
    const q = Object.values(ttm?.inputs || {}).map((x) => x.value);
    const sum = q.reduce((a, b) => a + b, 0);
    if (q.length !== 4) p.push(`${k.ticker}: TTM EPS from ${q.length} quarters`);
    else if (Math.abs(sum - ttm.value) > 0.011) p.push(`${k.ticker}: TTM ${ttm.value} != quarters ${sum.toFixed(2)}`);
    const re = price / sum;
    if (Math.abs(re - pe.value) / Math.abs(re) > 0.01) p.push(`${k.ticker}: P/E ${pe.value.toFixed(2)} vs ${re.toFixed(2)}`);
    n++;
  }
  check('E25', p, `${n} P/E values recomputed from cited price and four quarters of diluted EPS, all within 1%`);
}
{
  // E26: every price is the close of the last trading day on or before the run date (2026 NYSE holidays listed)
  const holidays = new Set(['2026-01-01', '2026-01-19', '2026-02-16', '2026-04-03', '2026-05-25', '2026-06-19', '2026-07-03', '2026-09-07', '2026-11-26', '2026-12-25']);
  const d = new Date(run.run_date + 'T12:00:00Z');
  while ([0, 6].includes(d.getUTCDay()) || holidays.has(d.toISOString().slice(0, 10))) d.setUTCDate(d.getUTCDate() - 1);
  const last = d.toISOString().slice(0, 10);
  const p = run.picks.filter((k) => k.price.state === 'ok' && k.price.as_of !== last).map((k) => `${k.ticker} price as of ${k.price.as_of}`);
  check('E26', p, `every ok price is the ${last} close (last trading day on or before ${run.run_date})`, 6);
}
{
  const rest = vErr.filter((e) => !claimed.has(e));
  check('RUN', rest, `scripts/validate-run.mjs: ${newestFile} valid (${vErr.length} problem(s) in total)`);
}

// ---------- E17 method content (rules.json side)
{
  const p = [];
  for (const r of rules) {
    if (!norm(logicMd).includes(norm(r.text))) p.push(`${r.id}: text not verbatim in logic.md`);
    if (r.plain.trim().split(/\s+/).length > 20) p.push(`${r.id}: gloss over 20 words`);
  }
  check('E17a', p, `${rules.length} rules: text verbatim in logic.md, gloss 20 words or fewer`);
}

// ---------- E30 stale label: unit test of the build-time helper
let staleHelper = null;
try { staleHelper = await import('../lib/stale.mjs'); } catch { /* reported below */ }
{
  const p = [];
  if (!staleHelper?.staleness) p.push('lib/stale.mjs with staleness(runDate, now) not found');
  else {
    const add = (n) => new Date(Date.parse(run.run_date + 'T12:00:00Z') + n * 864e5);
    const a = staleHelper.staleness(run.run_date, add(30));
    const b = staleHelper.staleness(run.run_date, add(31));
    if (a.stale) p.push('stale at 30 days');
    if (!b.stale) p.push('not stale at 31 days');
    if (b.stale && b.label !== `Data as of ${run.run_date}, 31 days old`) p.push(`label "${b.label}"`);
  }
  check('E30a', p, 'helper: not stale at 30 days; "Data as of DATE, 31 days old" at 31 days');
}

// ---------- static file scans of out/
const htmlText = Object.fromEntries(htmlFiles.map((f) => [f, readFileSync(f, 'utf8')]));
if (!haveOut) report('OUT', 'FAIL', 'out/index.html missing: run `npm run build` first');
else {
  const p = htmlFiles.filter((f) => !htmlText[f].includes('Not investment advice')).map((f) => relative(OUT, f));
  check('E14', p, `"Not investment advice" in all ${htmlFiles.length} exported HTML pages`);

  const p31 = htmlFiles.filter((f) => !/closes from the run date, not live prices/i.test(htmlText[f])).map((f) => relative(OUT, f));
  check('E31', p31, `every page states prices are closes from the run date, not live prices`);

  // E21: newest run only; no older run file name, no run JSON shipped
  const p21 = [];
  for (const old of runFiles.slice(0, -1)) {
    const stem = old.replace('.json', '');
    for (const f of outFiles) if (/\.(html|js|txt|json)$/.test(f) && readFileSync(f, 'utf8').includes(`runs/${stem}`)) p21.push(`${relative(OUT, f)} references ${old}`);
  }
  if (!htmlText[join(OUT, 'index.html')].includes(run.run_date)) p21.push(`landing does not show ${run.run_date}`);
  for (const f of outFiles) if (/runs\/.*\.json$/.test(f)) p21.push(`${relative(OUT, f)} shipped`);
  check('E21', p21, `site renders ${newestFile} (newest of ${runFiles.length}); no older run referenced, no run file shipped`);

  // payload: the 1.8 MB run file is not shipped whole
  const big = outFiles.filter((f) => statSync(f).size > 600_000).map((f) => `${relative(OUT, f)} ${(statSync(f).size / 1e6).toFixed(2)} MB`);
  const total = outFiles.reduce((a, f) => a + statSync(f).size, 0);
  check('SIZE', big, `largest file under 0.6 MB; out/ is ${(total / 1e6).toFixed(2)} MB in ${outFiles.length} files`);

  // E30b: stale label present iff the build is more than 30 days after the run
  if (staleHelper?.staleness) {
    const { stale } = staleHelper.staleness(run.run_date, new Date());
    const p30 = htmlFiles.filter((f) => /Data as of \d{4}-\d{2}-\d{2}, \d+ days old/.test(htmlText[f]) !== stale).map((f) => relative(OUT, f));
    check('E30b', p30, `built output ${stale ? 'shows' : 'omits'} the stale label on every page, as the build date requires`);
  }
}

// ---------- E15 E16 E13 E1 E5 E8 E9 E17 E3 E10 E19 E20 SEC3(requests) WR1 in a headless browser
const vercel = existsSync(join(ROOT, 'vercel.json')) ? JSON.parse(readFileSync(join(ROOT, 'vercel.json'), 'utf8')) : null;
const headerList = (vercel?.headers || []).flatMap((h) => h.headers || []);
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.txt': 'text/plain', '.json': 'application/json', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.png': 'image/png' };
const serve = () => new Promise((resolve) => {
  const srv = createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    let f = join(OUT, p);
    if (existsSync(f) && statSync(f).isDirectory()) f = join(f, 'index.html');
    if (!existsSync(f)) { res.writeHead(404); return res.end('not found'); }
    const h = { 'content-type': MIME[extname(f)] || 'application/octet-stream' };
    for (const { key, value } of headerList) h[key] = value;
    res.writeHead(200, h);
    res.end(readFileSync(f));
  });
  srv.listen(0, '127.0.0.1', () => resolve(srv));
});

const BANNED_HOSTS = /(^|\.)(sec\.gov|finnhub\.io|anthropic\.com)$/;
const WR_PATTERNS = [
  ['em dash', /—/],
  ['"not X, but Y"', /\bnot\b[^.!?]{1,80}?,\s*(not\b[^.!?]{1,80}?,\s*)?but\b/i],
  ['"lands"', /\blands\b/i],
  ['"hit harder"', /\bhit harder\b/i],
  ['"in the room"', /\bin the room\b/i],
  ['"that\'s exactly"', /\bthat['’]s exactly\b/i],
  ['"in a world where"', /\bin a world where\b/i],
];

const pw = haveOut ? loadPlaywright() : null;
if (haveOut && !pw) report('PW', 'FAIL', 'playwright not found; browser checks not run');
if (pw) {
  console.log(`\nbrowser checks · playwright ${pwVersion || '?'} · chromium headless`);
  const srv = await serve();
  const base = `http://127.0.0.1:${srv.address().port}`;
  const browser = await pw.chromium.launch();
  const p13 = [], p15 = [], p16 = [], pSec3 = [], pCsp = [], pWr = [];
  let requests = 0;
  const visible = {};

  const ctxFor = (opts) => browser.newContext(opts);
  const watch = (page, route) => {
    page.on('request', (r) => {
      requests++;
      const u = new URL(r.url());
      if (BANNED_HOSTS.test(u.hostname)) p13.push(`${route} requested ${u.hostname}`);
      if (u.origin !== base && !u.protocol.startsWith('data')) pSec3.push(`${route} requested ${u.origin}`);
    });
    page.on('console', (m) => { if (/Content Security Policy|Refused to/i.test(m.text())) pCsp.push(`${route}: ${m.text().slice(0, 120)}`); });
  };

  // Desktop pass: requests, visible text, per-page DOM facts
  const desk = await ctxFor({ viewport: { width: 1440, height: 900 } });
  const dom = {};
  for (const route of routes) {
    const page = await desk.newPage();
    watch(page, route);
    await page.goto(base + route, { waitUntil: 'networkidle' });
    visible[route] = await page.evaluate(() => {
      const H = 'h1,h2,h3,h4,h5,h6';
      const blocks = [];
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      const byBlock = new Map();
      while (walker.nextNode()) {
        const n = walker.currentNode;
        const el = n.parentElement;
        if (!el || el.closest('script,style,noscript,[aria-hidden="true"],svg')) continue;
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden') continue;
        const block = el.closest('p,li,td,th,dd,dt,figcaption,blockquote,caption,h1,h2,h3,h4,h5,h6,label,summary,div,span') || el;
        const key = block.closest('p,li,td,th,dd,dt,figcaption,blockquote,caption,h1,h2,h3,h4,h5,h6,summary') || block;
        if (!byBlock.has(key)) byBlock.set(key, { text: '', heading: !!key.closest(H), data: !!key.closest('[data-source-text]') });
        byBlock.get(key).text += n.textContent;
      }
      for (const v of byBlock.values()) blocks.push(v);
      return blocks;
    });
    dom[route] = await page.evaluate(() => {
      const q = (s) => [...document.querySelectorAll(s)];
      const txt = (el) => (el?.textContent || '').replace(/\s+/g, ' ').trim();
      return {
        figures: q('[data-figure]').map((el) => ({
          name: el.getAttribute('data-figure'),
          state: el.getAttribute('data-state'),
          link: !!el.querySelector('a[href^="http"]'),
          asof: /\d{4}-\d{2}-\d{2}/.test(el.querySelector('[data-asof]')?.textContent || ''),
        })),
        thesis: txt(document.querySelector('[data-testid="thesis"]')),
        scores: q('[data-score]').map((el) => Number(el.getAttribute('data-value'))),
        charts: q('[data-chart]').map((el) => ({ name: el.getAttribute('data-chart'), years: (el.getAttribute('data-years') || '').split(',').filter(Boolean) })),
        risks: q('[data-testid="risks"] li').length,
        windows: q('[data-window]').map((el) => el.getAttribute('data-window')),
        cuts: q('[data-cut]').map((el) => ({ ticker: el.getAttribute('data-ticker'), rule: el.getAttribute('data-rule-id'), reason: txt(el.querySelector('[data-reason]')), link: !!el.querySelector('a[href^="http"]'), mean: el.querySelector('[data-mean]') ? txt(el.querySelector('[data-mean]')) : null })),
        states: q('[data-rule-state]').map((el) => ({ ticker: el.getAttribute('data-ticker'), rule: el.getAttribute('data-rule-id'), state: el.getAttribute('data-rule-state'), label: txt(el), link: !!el.querySelector('a[href^="http"]') })),
        categories: q('[data-category]').map((el) => ({ ticker: el.getAttribute('data-ticker'), category: el.getAttribute('data-category'), test: el.getAttribute('data-test-met') })),
        method: q('[data-rule]').map((el) => ({ id: el.getAttribute('data-rule'), text: txt(el.querySelector('[data-rule-text]')), plain: txt(el.querySelector('[data-rule-plain]')) })),
        pickLinks: q('[data-testid="board"] a[href*="/pick/"]').map((a) => a.getAttribute('href')),
      };
    });
    await page.close();
  }

  // E1 above the fold at 1440x900
  {
    const page = await desk.newPage();
    await page.goto(base + '/', { waitUntil: 'networkidle' });
    const p = [];
    for (const id of ['run-date', 'notice', 'funnel', 'board']) {
      const box = await page.locator(`[data-testid="${id}"]`).first().boundingBox().catch(() => null);
      if (!box) p.push(`${id} not found`);
      else if (box.y + box.height > 900) p.push(`${id} bottom at ${Math.round(box.y + box.height)} px`);
      else if (box.y < 0) p.push(`${id} above the page`);
    }
    check('E1', p, 'run date, notice, funnel and picks board all end above 900 px at 1440x900');
    // E8: tile click, then a cited source link on the pick page
    const p8 = [];
    const tile = page.locator('[data-testid="board"] a[href*="/pick/"]').first();
    if (!(await tile.count())) { p8.push('no pick tile on the board'); check('E8', p8, ''); }
    else {
      await Promise.all([page.waitForURL(/\/pick\//, { timeout: 8000 }).catch(() => {}), tile.click()]);
      await page.waitForLoadState('networkidle');
      await page.locator('[data-figure] a[href^="http"]').first().waitFor({ timeout: 8000 }).catch(() => {});
      const url = page.url();
      const evid = await page.locator('[data-figure] a[href^="http"]').count();
      if (!/\/pick\//.test(url)) p8.push(`tile opened ${url}`);
      if (!evid) p8.push('pick page shows no cited source link');
      check('E8', p8, `click 1 opens ${new URL(url).pathname}; click 2 opens one of ${evid} cited source links`);
    }
    await page.close();
  }
  await desk.close();

  // E15 at 390 px and E16 with reduced motion
  const mob = await ctxFor({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  let heroSeen = 0;
  for (const route of routes) {
    const page = await mob.newPage();
    watch(page, route);
    await page.addInitScript(() => {
      window.__mut = 0;
      window.addEventListener('load', () => {
        setTimeout(() => {
          new MutationObserver((m) => { window.__mut += m.length; }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['d', 'transform', 'style', 'class', 'x', 'y', 'width', 'height', 'points', 'data-char'] });
        }, 800);
      });
    });
    await page.goto(base + route, { waitUntil: 'networkidle' });
    const sw = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
    if (sw.sw > sw.cw) p15.push(`${route} scrollWidth ${sw.sw} > ${sw.cw}`);
    if (await page.locator('[data-hero]').count()) await page.waitForTimeout(2300);
    const m = await page.evaluate(() => {
      const heroes = [...document.querySelectorAll('[data-hero]')];
      const running = document.getAnimations().filter((a) => a.playState === 'running').length;
      const trans = heroes.flatMap((h) => [h, ...h.querySelectorAll('*')]).filter((el) => {
        const cs = getComputedStyle(el);
        return cs.transitionDuration.split(',').some((d) => parseFloat(d) > 0) || cs.animationName !== 'none' && cs.animationDuration.split(',').some((d) => parseFloat(d) > 0);
      }).length;
      return { heroes: heroes.map((h) => h.getAttribute('data-hero')), running, trans, mut: window.__mut };
    });
    heroSeen += m.heroes.length;
    if (m.running) p16.push(`${route}: ${m.running} running animation(s)`);
    if (m.trans) p16.push(`${route}: ${m.trans} element(s) with motion styles`);
    if (m.heroes.length && m.mut) p16.push(`${route}: ${m.mut} DOM change(s) after load in a hero page`);
    await page.close();
  }
  await mob.close();
  check('E15', p15, `no sideways scroll at 390 px on ${routes.length} pages`);
  if (!heroSeen) p16.push('no [data-hero] piece found on any page');
  check('E16', p16, `with reduced motion: no running animation, no motion styles and no DOM change after load (${heroSeen} hero piece(s) seen)`);
  check('E13', p13, `${requests} requests across ${routes.length} pages x 2 passes; none to sec.gov, finnhub.io or anthropic.com`);

  // E5 E9 pick pages
  {
    const p5 = [], p9 = [];
    if (pickRoutes.length !== run.picks.length) p9.push(`${pickRoutes.length} pick pages for ${run.picks.length} picks`);
    let figs = 0;
    for (const r of pickRoutes) {
      const d = dom[r];
      if (!d.figures.length) p5.push(`${r}: no [data-figure]`);
      for (const f of d.figures) {
        figs++;
        if (!f.link) p5.push(`${r} ${f.name}: no source link`);
        if (!f.asof) p5.push(`${r} ${f.name}: no as-of date`);
      }
      const sent = (d.thesis.match(/[^.!?]+[.!?]+(\s|$)/g) || []).length;
      if (sent < 2 || sent > 3) p9.push(`${r}: thesis has ${sent} sentences`);
      if (d.scores.length !== 9 || d.scores.some((s) => !(s >= 1 && s <= 10))) p9.push(`${r}: ${d.scores.length} scores`);
      for (const c of ['revenue', 'margins']) {
        const ch = d.charts.find((x) => x.name === c);
        if (!ch) p9.push(`${r}: no ${c} chart`);
        else if (ch.years.length !== 5) p9.push(`${r}: ${c} chart has ${ch.years.length} years`);
      }
      if (!d.risks) p9.push(`${r}: no risks`);
      if (!d.windows.length || d.windows.some((w) => !['0-12m', '1-3y', '3y+'].includes(w))) p9.push(`${r}: catalyst windows ${d.windows.join(',')}`);
    }
    check('E5', p5, `${figs} figures on ${pickRoutes.length} pick pages, each with a source link and an as-of date`);
    check('E9', p9, `${pickRoutes.length} pick pages: thesis 2-3 sentences, nine scores, revenue and margin charts over 5 fiscal years, risks, windowed catalysts`);
  }

  // E3 E10 E19 E20 on step pages
  {
    const p3 = [], p10 = [], p19 = [], p20 = [];
    const byStep = Object.fromEntries(run.steps.map((s) => [s.step, s]));
    if (stepRoutes.length !== 4) p3.push(`${stepRoutes.length} step pages`);
    for (const r of stepRoutes) {
      const n = Number(r.match(/\/step\/(\d)/)?.[1]);
      const s = byStep[n];
      const d = dom[r];
      if (!s) continue;
      for (const c of s.cuts) {
        const shown = d.cuts.find((x) => x.ticker === c.ticker);
        if (!shown) { p3.push(`${r}: cut ${c.ticker} not shown`); continue; }
        if (shown.rule !== c.rule_id) p3.push(`${r}: ${c.ticker} shows ${shown.rule}`);
        if (!shown.reason) p3.push(`${r}: ${c.ticker} without reason`);
        if (c.rule_id === '3-RANK' ? !shown.mean : !shown.link) p3.push(`${r}: ${c.ticker} without ${c.rule_id === '3-RANK' ? 'mean score' : 'source link'}`);
      }
      // rule states may sit on the step page or on its per-stock pages /step/N/TICKER/
      const allStates = [...d.states, ...stockStepRoutes.filter((x) => x.startsWith(r)).flatMap((x) => dom[x].states)];
      for (const [t, rs] of Object.entries(s.rule_states || {})) for (const [id, st] of Object.entries(rs)) {
        const shown = allStates.find((x) => x.ticker === t && x.rule === id);
        if (!shown) { p10.push(`${r}: ${t} ${id} state not shown`); continue; }
        if (shown.state !== st.state) p10.push(`${r}: ${t} ${id} shows ${shown.state}, run says ${st.state}`);
        const want = { not_checked: /not checked/i, data_missing: /data missing/i, pass: /pass/i, fail: /fail/i }[st.state];
        if (want && !want.test(shown.label)) p10.push(`${r}: ${t} ${id} label "${shown.label.slice(0, 30)}"`);
        if (st.state === 'pass' && st.reason === 'no evidence of failure found' && !(/no evidence of failure found/i.test(shown.label) && (!st.query || shown.label.includes(norm(st.query))))) p20.push(`${r}: ${t} ${id} lacks the no-evidence reason or its query`);
        if (st.state === 'fail' && rules.find((x) => x.id === id)?.kind === 'judgement' && !shown.link) p20.push(`${r}: ${t} ${id} judgement fail without a source link`);
      }
      if (n === 1) for (const [t, c] of Object.entries(s.categories || {})) {
        const shown = d.categories.find((x) => x.ticker === t);
        if (!shown || shown.category !== c.category || !shown.test) p19.push(`${r}: ${t} category not shown`);
      }
    }
    check('E3s', p3, `every cut appears on its step page with rule id, reason and source (or mean score)`);
    check('E10s', p10, `every rule state appears on the step pages or their per-stock pages with its own label; none is shown as pass or cut`);
    check('E19s', p19, `Step 1 page shows each stock's category and the test met`);
    check('E20s', p20, 'judgement passes show "no evidence of failure found" with the search query; judgement fails link a source');
  }

  // E17 method page
  {
    const p = [];
    const d = dom['/method/'];
    if (!d) p.push('/method/ not exported');
    else for (const r of rules) {
      const m = d.method.find((x) => x.id === r.id);
      if (!m) { p.push(`${r.id} missing`); continue; }
      if (m.text !== norm(r.text)) p.push(`${r.id}: text differs`);
      if (m.plain !== norm(r.plain)) p.push(`${r.id}: gloss differs`);
    }
    check('E17', p, `all ${rules.length} rules on /method/ with id, verbatim text and gloss`);
  }

  // WR1 banned writing patterns in visible text (data-source-text blocks are run-file quotes, checked too)
  for (const [route, blocks] of Object.entries(visible)) {
    for (const b of blocks) {
      const t = norm(b.text);
      if (!t) continue;
      for (const [name, re] of WR_PATTERNS) if (re.test(t)) pWr.push(`${route} ${name}: "${t.slice(0, 70)}"`);
      const sentences = t.match(/[^.!?]+[.!?]+(?=\s|$)/g) || [];
      for (const s of sentences.map(norm)) {
        if (/^(That|And)\b/.test(s)) pWr.push(`${route} starts with That/And: "${s.slice(0, 60)}"`);
        const words = s.split(/\s+/).filter((w) => /[A-Za-z]/.test(w));
        if (!b.heading && words.length >= 2 && words.length <= 3 && !/\d/.test(s)) pWr.push(`${route} ${words.length}-word sentence: "${s}"`);
      }
    }
  }
  check('WR1', [...new Set(pWr)], `visible text of ${routes.length} pages has no banned pattern`, 8);

  // SEC3 (requests part) and SEC7 headers behaviour
  const scriptsExternal = Object.entries(htmlText).flatMap(([f, h]) => [...h.matchAll(/<(script|link|img|iframe)\b[^>]*\b(src|href)="(https?:)?\/\/([^"/]+)/g)].filter((m) => m[1] !== 'link' || /rel="(stylesheet|preload|modulepreload|icon)"/.test(m[0])).map((m) => `${relative(OUT, f)} loads ${m[4]}`));
  global.__sec3 = [...new Set([...pSec3, ...scriptsExternal])];
  global.__csp = pCsp;

  await browser.close();
  srv.close();
}

// ---------- E12 / SEC1 secrets in history, branch diff and out/
const envVals = (() => {
  try {
    return readFileSync(join(ROOT, '.env'), 'utf8').split('\n').map((l) => l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)$/)).filter(Boolean)
      .map((m) => ({ name: m[1], value: m[2].trim().replace(/^["']|["']$/g, '') })).filter((x) => x.value.length >= 6);
  } catch { return []; }
})();
const SECRET_RES = [
  ['sk-ant- key', /sk-ant-[A-Za-z0-9_-]{8,}/],
  ['Bearer token', /Bearer\s+[A-Za-z0-9._~+/-]{16,}=*/],
  ['private key', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ['KEY/TOKEN/SECRET assignment', /\b[A-Za-z0-9_]*(KEY|TOKEN|SECRET)[A-Za-z0-9_]*["']?\s*[:=]\s*["'`][A-Za-z0-9_\-+/=.]{32,}["'`]/i],
  ['KEY/TOKEN/SECRET env line', /^\+?\s*(export\s+)?[A-Z0-9_]*(KEY|TOKEN|SECRET)[A-Z0-9_]*=[A-Za-z0-9_\-+/=.]{32,}\s*$/m],
  ['AWS key', /AKIA[0-9A-Z]{16}/],
  ['GitHub token', /gh[pousr]_[A-Za-z0-9]{30,}/],
];
const scanText = (text, where, out) => {
  for (const [name, re] of SECRET_RES) if (re.test(text)) out.push(`${where}: ${name}`);
  for (const v of envVals) if (text.includes(v.value)) out.push(`${where}: value of ${v.name}`);
};
{
  const p = [];
  // full history of every ref, one commit at a time
  const commits = sh('git rev-list --all').trim().split('\n').filter(Boolean);
  for (const c of commits) {
    const patch = sh(`git show --no-color --format= ${c} -- . ':!package-lock.json'`);
    scanText(patch, `commit ${c.slice(0, 8)}`, p);
  }
  const envCommitted = sh('git log --all --format=%h -- .env').trim();
  if (envCommitted) p.push(`.env committed in ${envCommitted.split('\n').join(',')}`);
  // working tree diff against origin/main (includes uncommitted changes)
  const diff = sh('git diff --no-color origin/main -- . ":!package-lock.json"');
  scanText(diff, 'diff vs origin/main', p);
  const untracked = sh('git ls-files --others --exclude-standard').trim().split('\n').filter(Boolean);
  for (const f of untracked) if (statSync(join(ROOT, f)).size < 5e6) scanText(readFileSync(join(ROOT, f), 'utf8'), `untracked ${f}`, p);
  check('SEC1', [...new Set(p)], `${commits.length} commits, the diff vs origin/main and untracked files: no key, token, private key, .env file or .env value`);
  const p12 = [...new Set(p)];
  for (const f of outFiles) if (/\.(html|js|txt|json|css)$/.test(f)) scanText(readFileSync(f, 'utf8'), `out/${relative(OUT, f)}`, p12);
  check('E12', [...new Set(p12)], `repo history and ${outFiles.length} built files hold no SEC_USER_AGENT value, sk-ant-, Bearer token or 32+ char KEY/TOKEN/SECRET`);
}

// ---------- SEC2 npm audit
{
  const r = spawnSync('npm', ['audit', '--json'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26 });
  try {
    const j = JSON.parse(r.stdout);
    const v = j.metadata?.vulnerabilities || {};
    const hc = (v.high || 0) + (v.critical || 0);
    const names = Object.entries(j.vulnerabilities || {}).filter(([, x]) => ['high', 'critical'].includes(x.severity)).map(([n, x]) => `${n} (${x.severity})`);
    report('SEC2', hc ? 'FAIL' : 'PASS', `main has no package.json (baseline 0); head: ${v.critical || 0} critical, ${v.high || 0} high, ${v.moderate || 0} moderate, ${v.low || 0} low${names.length ? ': ' + names.join(', ') : ''}`);
  } catch {
    report('SEC2', 'FAIL', `npm audit gave no JSON (${(r.stderr || '').trim().slice(0, 100)})`);
  }
}

// ---------- SEC3 env var names, outbound hosts, third-party scripts
{
  const p = [];
  const SPEC_ENV = new Set(['SEC_USER_AGENT']);
  const RUNTIME_OK = new Set(['NODE_ENV']);
  const srcFiles = ['app', 'components', 'lib', 'scripts'].filter((d) => existsSync(join(ROOT, d))).flatMap((d) => walk(join(ROOT, d)))
    .concat(['next.config.mjs'].map((f) => join(ROOT, f))).filter((f) => /\.(m?[jt]sx?)$/.test(f));
  const names = new Set();
  const hosts = new Set();
  for (const f of srcFiles) {
    const t = readFileSync(f, 'utf8');
    for (const m of t.matchAll(/process\.env(?:\.([A-Z0-9_]+)|\[['"]([A-Z0-9_]+)['"]\])/g)) names.add(m[1] || m[2]);
    // every absolute URL literal in source (scripts, lib, app, components): the hosts the code can reach
    for (const m of t.matchAll(/https?:\/\/([a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/g)) hosts.add(m[1]);
  }
  for (const n of names) if (!SPEC_ENV.has(n) && !RUNTIME_OK.has(n)) p.push(`env var ${n} not named in spec`);
  const envEx = readFileSync(join(ROOT, '.env.example'), 'utf8').match(/^[A-Z0-9_]+(?==)/gm) || [];
  for (const n of envEx) if (!SPEC_ENV.has(n)) p.push(`.env.example names ${n}`);
  for (const h of hosts) if (!/(^|\.)sec\.gov$/.test(h) && !/^(ui\.shadcn\.com|openapi\.vercel\.sh)$/.test(h)) p.push(`outbound host ${h} not in spec`);
  for (const x of global.__sec3 || []) p.push(x);
  check('SEC3', p, `env vars: ${[...names].join(', ') || 'none'}; source hosts: ${[...hosts].join(', ') || 'none'}; the site loads nothing off its own origin`);
}

// ---------- SEC4 personal data, internal addresses, keys in out/
{
  const p = [];
  for (const f of outFiles) {
    if (!/\.(html|js|txt|json|css)$/.test(f)) continue;
    const t = readFileSync(f, 'utf8');
    const rel = relative(OUT, f);
    const emails = [...t.matchAll(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g)].map((m) => m[0]).filter((e) => !/\.(png|jpg|svg|js|css|woff2?)$/i.test(e) && !/^[a-z0-9-]+@\d/.test(e));
    if (emails.length) p.push(`${rel}: ${emails.length} email address(es)`);
    if (/\b(10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3})\b/.test(t)) p.push(`${rel}: private IP address`);
    if (/https?:\/\/(localhost|127\.0\.0\.1)/.test(t)) p.push(`${rel}: localhost URL`);
    if (/\/(home|Users|root)\/[A-Za-z0-9_.-]+\//.test(t)) p.push(`${rel}: local file path`);
    const keys = [];
    scanText(t, rel, keys);
    p.push(...keys);
  }
  check('SEC4', [...new Set(p)], `${outFiles.length} built files: no email, private address, local path or key`);
}

// ---------- SEC7 headers in vercel.json (and the CSP lets the site run)
{
  const p = [];
  const h = Object.fromEntries(headerList.map(({ key, value }) => [key.toLowerCase(), value]));
  if (!vercel) p.push('vercel.json missing');
  if (!/max-age=\d{6,}/.test(h['strict-transport-security'] || '')) p.push('no HSTS with a max-age');
  const csp = h['content-security-policy'] || '';
  if (!csp) p.push('no Content-Security-Policy');
  if (!/default-src 'self'/.test(csp)) p.push("CSP lacks default-src 'self'");
  if (/https?:|\*/.test(csp.replace(/upgrade-insecure-requests/, ''))) p.push('CSP allows a remote origin');
  if (!/frame-ancestors 'none'/.test(csp) && (h['x-frame-options'] || '').toUpperCase() !== 'DENY') p.push('no frame-ancestors none or X-Frame-Options DENY');
  if (!h['permissions-policy']) p.push('no Permissions-Policy');
  for (const x of global.__csp || []) p.push(`CSP blocked: ${x}`);
  const note = /'unsafe-inline'/.test(csp.match(/script-src[^;]*/)?.[0] || '') ? "; script-src keeps 'unsafe-inline' for Next's inline payload" : '';
  check('SEC7', p, `vercel.json sends HSTS, CSP (self only), frame-ancestors none, X-Frame-Options DENY and Permissions-Policy; no CSP violation in the browser${note}`);
}

// ---------- SEC10 supply chain
{
  const p = [];
  if (!sh('git ls-files package-lock.json').trim()) p.push('package-lock.json not committed');
  const lock = JSON.parse(readFileSync(join(ROOT, 'package-lock.json'), 'utf8'));
  const inst = Object.entries(lock.packages || {}).filter(([, v]) => v.hasInstallScript).map(([k]) => k.replace(/^node_modules\//, ''));
  for (const n of inst) p.push(`${n} runs an install script`);
  const wf = existsSync(join(ROOT, '.github/workflows')) ? walk(join(ROOT, '.github/workflows')) : [];
  for (const f of wf) for (const m of readFileSync(f, 'utf8').matchAll(/uses:\s*([^\s#]+)/g)) if (!/@[0-9a-f]{40}$/.test(m[1]) && !m[1].startsWith('./')) p.push(`${relative(ROOT, f)}: ${m[1]} not pinned to a sha`);
  check('SEC10', p, `package-lock.json committed; ${Object.keys(lock.packages || {}).length - 1} locked packages, none with an install script; ${wf.length} workflow file(s)`);
}

// ---------- E30 full rebuild with the clock 31 days ahead (optional)
if (args.has('--rebuild-stale')) {
  const shift = (Date.parse(run.run_date + 'T12:00:00Z') + 31 * 864e5) - Date.now();
  const clock = `${pathToFileURL(join(ROOT, 'checks/fake-clock.mjs')).href}?shift=${Math.round(shift)}`;
  const b1 = spawnSync(process.execPath, ['--import', clock, join(ROOT, 'node_modules/next/dist/bin/next'), 'build'], { cwd: ROOT, encoding: 'utf8' });
  const p = [];
  if (b1.status !== 0) p.push('stale build failed');
  else {
    const want = new RegExp(`Data as of ${run.run_date}, 31 days old`);
    const pages = walk(OUT).filter((f) => f.endsWith('.html') && !/\/(404|_not-found)/.test(f));
    for (const f of pages) if (!want.test(readFileSync(f, 'utf8'))) p.push(`${relative(OUT, f)} lacks the label`);
  }
  const b2 = spawnSync('npx', ['next', 'build'], { cwd: ROOT, encoding: 'utf8' });
  if (b2.status !== 0) p.push('normal rebuild failed');
  check('E30', p, `rebuilt with the clock at run date + 31 days: every page shows "Data as of ${run.run_date}, 31 days old"; out/ rebuilt normally after`);
}

// ---------- skipped: need a judge or the network
const SKIPPED = {
  E6: 'links resolve: network fetch of third-party pages (S3)',
  E7: 'EDGAR accuracy sample: needs data.sec.gov with SEC_USER_AGENT (S3)',
  E29: 'latest filing: needs EDGAR submissions (S3)',
  SEC5: 'not relevant (GK, 5 Dec 2026)',
  SEC6: '/security-review on the final diff (judge)',
  SEC8: 'not relevant (GK, 5 Dec 2026)',
  SEC9: 'not relevant (GK, 5 Dec 2026)',
  WR2: 'human voice (judge)',
};
if (!args.has('--rebuild-stale')) SKIPPED.E30 = 'full rebuild with the clock moved: run with --rebuild-stale (E30a and E30b cover the helper and this build)';
for (const [id, why] of Object.entries(SKIPPED)) report(id, 'SKIP', why);

const n = (s) => results.filter((r) => r.status === s).length;
console.log(`\nsummary: ${n('PASS')} pass, ${n('FAIL')} fail, ${n('SKIP')} skipped`);
if (n('FAIL')) console.log(`failing: ${results.filter((r) => r.status === 'FAIL').map((r) => r.id).join(', ')}`);
process.exit(n('FAIL') ? 1 : 0);
