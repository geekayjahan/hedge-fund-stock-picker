import Link from 'next/link';
import { getLatestRun, getRule, getRules, STEP_NAMES } from '@/lib/data';
import { RuleStateRow, sentence } from '@/components/site/RuleState';
import { SourceLinks } from '@/components/site/Source';
import { titleCase } from '@/lib/format';
import type { RuleStateName } from '@/lib/types';

export const dynamicParams = false;
export function generateStaticParams() {
  return getLatestRun().steps.flatMap((s) => Object.keys(s.rule_states || {}).map((t) => ({ n: String(s.step), ticker: t })));
}

export async function generateMetadata({ params }: { params: Promise<{ n: string; ticker: string }> }) {
  const { n, ticker } = await params;
  return { title: `${ticker} in Step ${n} · Hedge Fund Stock Picker` };
}

const ORDER: RuleStateName[] = ['fail', 'data_missing', 'not_checked', 'pass'];

export default async function StockStepPage({ params }: { params: Promise<{ n: string; ticker: string }> }) {
  const { n, ticker } = await params;
  const run = getLatestRun();
  const step = run.steps.find((s) => s.step === Number(n))!;
  const u = run.universe.find((x) => x.ticker === ticker)!;
  const order = Object.fromEntries(getRules().map((r, i) => [r.id, i]));
  const rs = Object.entries(step.rule_states?.[ticker] || {}).sort((a, b) => (order[a[0]] ?? 999) - (order[b[0]] ?? 999));
  const cut = step.cuts.find((c) => c.ticker === ticker);
  const cat = run.steps[0].categories?.[ticker];
  const isPick = run.picks.some((p) => p.ticker === ticker);
  const count = (k: RuleStateName) => rs.filter(([, s]) => s.state === k).length;
  const failed = rs.filter(([, s]) => s.state === 'fail').map(([id]) => id);

  return (
    <main className="wrap step-page">
      <p className="crumbs mono">
        <Link href={`/step/${step.step}/`}>Step {step.step}: {STEP_NAMES[step.step]}</Link> / {ticker}
      </p>
      <header className="step-head">
        <p className="eyebrow">{cat ? `${cat.category} · test met: ${cat.test_met}` : 'Rule results'}</p>
        <h1 className="page-title"><span className="mono">{ticker}</span> {titleCase(u.name)}</h1>
        <p className="lede">
          {cut
            ? `${ticker} leaves the method at Step ${step.step}, and the cut cites rule ${cut.rule_id}.`
            : `${ticker} meets every rule at Step ${step.step} that the run could check, so it continues.`}{' '}
          {isPick && <Link href={`/pick/${ticker}/`}>Open the pick page for {ticker}.</Link>}
        </p>
        {failed.length > 1 && (
          <p data-failed-rules>
            {ticker} failed {failed.length} rules at this step: {failed.map((id, i) => (
              <span key={id}>{i ? (i === failed.length - 1 ? ' and ' : ', ') : ''}<span className="mono">{id}</span></span>
            ))}.
          </p>
        )}
        {cut && (
          <div className="cut-box">
            <p data-source-text>{sentence(cut.reason)}</p>
            <SourceLinks of={cut.source} />
          </div>
        )}
        <p className="muted">
          {ORDER.filter((k) => count(k)).map((k) => `${count(k)} ${k === 'not_checked' ? 'not checked' : k === 'data_missing' ? 'with data missing' : k === 'pass' ? 'passed' : 'failed'}`).join(', ')}.
          {' '}A rule that is not checked or has data missing does not pass and does not cut.
        </p>
      </header>
      <ul className="rs-list block">
        {rs.map(([id, st]) => <RuleStateRow key={id} ticker={ticker} id={id} st={st} plain={getRule(id)?.plain} />)}
      </ul>
    </main>
  );
}
