import Link from 'next/link';
import { getLatestRun, getRule, STEP_NAMES, STEP_PROMPTS } from '@/lib/data';
import { SourceLinks } from '@/components/site/Source';
import { StateBadge, sentence } from '@/components/site/RuleState';
import { titleCase } from '@/lib/format';
import type { RuleStateName } from '@/lib/types';

export const dynamicParams = false;
export function generateStaticParams() {
  return getLatestRun().steps.map((s) => ({ n: String(s.step) }));
}

export async function generateMetadata({ params }: { params: Promise<{ n: string }> }) {
  const { n } = await params;
  return { title: `Step ${n}: ${STEP_NAMES[Number(n)]} · Hedge Fund Stock Picker` };
}

const ABOUT: Record<number, string[]> = {
  1: [
    'Prompt 1.a finds the Universe of candidates and cuts nothing. Prompt 1.b then screens each candidate.',
    'Each candidate gets one category from the first test it meets. The rules of its category and the shared rules then apply, and a candidate that fails one rule leaves at this step.',
  ],
  2: ['Prompt 2 checks the story behind each survivor. The social-sentiment rule and the anti-hype filters apply here, and a stock that fails one of them leaves at this step.'],
  3: [
    'Prompt 3 applies its exclusion rules first. It then scores each survivor from 1 to 10 on nine criteria and ranks the survivors by the mean score.',
    'Ties go to the higher Financial Quality score and then to the ticker in alphabetical order. The top 15 become picks, and a stock ranked below 15th is cut with the rule 3-RANK.',
  ],
  4: ['Prompt 4 cuts nothing. It builds the pick pages, which show the thesis, the prices, the ratios, five fiscal years of filings, the risks and the catalysts.'],
};

const ORDER: RuleStateName[] = ['fail', 'data_missing', 'not_checked', 'pass'];

export default async function StepPage({ params }: { params: Promise<{ n: string }> }) {
  const { n } = await params;
  const run = getLatestRun();
  const step = run.steps.find((s) => s.step === Number(n))!;
  const names = Object.fromEntries(run.universe.map((u) => [u.ticker, titleCase(u.name)]));
  const pickSet = new Set(run.picks.map((p) => p.ticker));
  const states = step.rule_states || {};
  const tickers = Object.keys(states);
  const tally: Record<RuleStateName, number> = { pass: 0, fail: 0, not_checked: 0, data_missing: 0 };
  for (const t of tickers) for (const st of Object.values(states[t])) tally[st.state]++;
  const prev = step.step > 1 ? run.steps.find((s) => s.step === step.step - 1) : null;

  return (
    <main className="wrap step-page">
      <nav className="step-tabs mono" aria-label="Steps">
        {run.steps.map((s) => (
          <Link key={s.step} href={`/step/${s.step}/`} aria-current={s.step === step.step ? 'page' : undefined}>
            Step {s.step} <span>{STEP_NAMES[s.step]}</span>
          </Link>
        ))}
      </nav>

      <header className="step-head">
        <p className="eyebrow">Step {step.step} of 4 · {STEP_PROMPTS[step.step]}</p>
        <h1 className="page-title">Step {step.step}: {STEP_NAMES[step.step]}</h1>
        {ABOUT[step.step].map((p) => <p key={p} className="lede">{p}</p>)}
        <dl className="step-counts">
          <div><dt>{step.step === 1 ? 'Universe' : `After step ${prev?.step}`}</dt><dd className="mono">{step.count_in}</dd></div>
          <div><dt>Cut here</dt><dd className="mono">{step.cuts.length}</dd></div>
          <div><dt>Continue</dt><dd className="mono accent">{step.count_out}</dd></div>
        </dl>
      </header>

      <section className="block">
        <h2 className="section-h">Cuts at this step</h2>
        {step.cuts.length === 0 ? (
          <p className="muted">No stock is cut at this step.</p>
        ) : (
          <ol className="cuts">
            {step.cuts.map((c) => {
              const rule = getRule(c.rule_id);
              return (
                <li key={c.ticker} className="cut" data-cut data-ticker={c.ticker} data-rule-id={c.rule_id}>
                  <div className="cut-who">
                    <span className="mono cut-ticker">{c.ticker}</span>
                    <span className="cut-name">{names[c.ticker]}</span>
                  </div>
                  <div className="cut-why">
                    <p className="cut-rule">
                      <StateBadge state="fail" />{' '}
                      <Link href={c.rule_id === '3-RANK' ? '/step/3/' : `/method/#${c.rule_id}`} className="mono">{c.rule_id}</Link>
                      {rule && <span className="cut-plain"> {rule.plain}</span>}
                    </p>
                    <p data-reason data-source-text>{sentence(c.reason)}</p>
                    {c.rule_id === '3-RANK'
                      ? <p className="mono" data-mean>Mean score {c.mean_score?.toFixed(2)}</p>
                      : <SourceLinks of={c.source} />}
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </section>

      <section className="block">
        <h2 className="section-h">Continue to the next {step.step === 4 ? 'page' : 'step'}</h2>
        <ul className="chips">
          {step.survivors.map((t) => (
            <li key={t}>
              {pickSet.has(t) ? <Link href={`/pick/${t}/`} className="chip mono">{t}</Link> : <span className="chip mono">{t}</span>}
            </li>
          ))}
        </ul>
        {step.step === 4 && <p className="muted">Select a ticker to open its pick page.</p>}
      </section>

      {step.step === 1 && step.categories && (
        <section className="block">
          <h2 className="section-h">Category of each candidate</h2>
          <p className="muted">
            The tests run in this order: Biotech/Pharma by SIC code, then AI-enhanced by AI revenue share, then Growth by
            3-year revenue growth. A candidate that meets none of them is Value.
          </p>
          <ul className="cats">
            {run.universe.map((u) => {
              const c = step.categories![u.ticker];
              if (!c) return null;
              return (
                <li key={u.ticker} data-category={c.category} data-ticker={u.ticker} data-test-met={c.test_met}>
                  <span className="mono cat-ticker">{u.ticker}</span>
                  <span className="cat-name">{names[u.ticker]}</span>
                  <span className="cat-cat">{c.category}</span>
                  <span className="cat-test mono">Test met: {c.test_met}</span>
                  {c.notes && <span className="cat-note" data-source-text>{sentence(c.notes)}</span>}
                  <SourceLinks of={c.evidence} compact />
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {step.step === 3 && step.scores && (
        <section className="block">
          <h2 className="section-h">Scores and ranks</h2>
          <p className="muted">Each score runs from 1 to 10. The pick pages give the reason and source for each score.</p>
          <div className="score-table" role="table" aria-label="Step 3 scores">
            {Object.entries(step.scores).sort((a, b) => a[1].rank - b[1].rank).map(([t, s]) => (
              <div key={t} role="row" className="score-row">
                <span role="cell" className="mono">{String(s.rank).padStart(2, '0')}</span>
                <span role="cell" className="mono">{pickSet.has(t) ? <Link href={`/pick/${t}/`}>{t}</Link> : t}</span>
                <span role="cell" className="score-cells mono" aria-label={s.criteria.map((c) => `${c.name} ${c.score}`).join(', ')}>
                  {s.criteria.map((c) => <span key={c.name} title={c.name}>{c.score}</span>)}
                </span>
                <span role="cell" className="mono accent">{s.mean.toFixed(2)}</span>
              </div>
            ))}
          </div>
          <p className="muted small">{step.scores[Object.keys(step.scores)[0]].criteria.map((c, i) => `${i + 1} ${c.name}`).join(' · ')}</p>
        </section>
      )}

      {tickers.length > 0 && (
        <section className="block">
          <h2 className="section-h">Rule results for each stock</h2>
          <p className="muted">
            This step records {tally.pass} passes, {tally.fail} fails, {tally.not_checked} rules not checked and{' '}
            {tally.data_missing} rules with data missing. A rule that is not checked or has data missing does not pass and
            does not cut. Select a stock to see each result with its reason and source.
          </p>
          <ul className="stocks">
            {tickers.map((t) => {
              const rs = Object.values(states[t]);
              const count = (k: RuleStateName) => rs.filter((s) => s.state === k).length;
              const cut = step.cuts.find((c) => c.ticker === t);
              return (
                <li key={t}>
                  <Link href={`/step/${step.step}/${t}/`} className="stock-row">
                    <span className="mono stock-ticker">{t}</span>
                    <span className="stock-name">{names[t]}</span>
                    <span className="stock-tally mono">
                      {ORDER.filter((k) => count(k)).map((k) => (
                        <span key={k} className={`tally tally-${k}`}>{count(k)} {k === 'not_checked' ? 'not checked' : k === 'data_missing' ? 'data missing' : k}</span>
                      ))}
                    </span>
                    <span className="stock-out mono">{cut ? `Cut on ${cut.rule_id}` : 'Continues'}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </main>
  );
}
