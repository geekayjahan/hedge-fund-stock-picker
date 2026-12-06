// One rule result for one stock. The four states carry their own label; "not checked" and "data missing" never read
// as a pass or a cut (spec §1 Not checked).
import Link from 'next/link';
import { SourceLinks } from './Source';
import { fmtFigure } from '@/lib/format';
import type { Figure, RuleState, RuleStateName } from '@/lib/types';

export const STATE_LABEL: Record<RuleStateName, string> = { pass: 'Pass', fail: 'Fail', not_checked: 'Not checked', data_missing: 'Data missing' };

export function StateBadge({ state }: { state: RuleStateName }) {
  return <span className={`state state-${state}`}>{STATE_LABEL[state]}</span>;
}

/** Capitalise and close a run-file phrase so it reads as a sentence. */
export function sentence(s?: string | null): string {
  const t = (s || '').trim();
  if (!t) return '';
  const c = t[0].toUpperCase() + t.slice(1);
  return /[.!?]$/.test(c) ? c : `${c}.`;
}

function valueText(v: RuleState['value']): string | null {
  if (!v || typeof v !== 'object' || (v as Figure).value === null || (v as Figure).value === undefined) return null;
  const f = v as Figure;
  if (f.unit && !['USD', 'USD/share', '%', 'x'].includes(f.unit)) {
    return `${Number(f.value).toLocaleString('en-US', { maximumFractionDigits: 2 })} ${f.unit}`;
  }
  return fmtFigure(f);
}

export function RuleStateRow({ ticker, id, st, plain }: { ticker: string; id: string; st: RuleState; plain?: string }) {
  const val = valueText(st.value);
  const src = st.source || (st.value && typeof st.value === 'object' && 'as_of' in st.value ? (st.value as Figure) : null);
  return (
    <li className="rs" data-rule-state={st.state} data-ticker={ticker} data-rule-id={id}>
      <div className="rs-head">
        <StateBadge state={st.state} />
        <Link href={`/method/#${id}`} className="mono rs-id">{id}</Link>
        {plain && <span className="rs-plain">{plain}</span>}
      </div>
      <div className="rs-body">
        {val && <p className="rs-val mono">Value: {val}</p>}
        {st.reason && <p data-source-text>{sentence(st.reason)}</p>}
        {st.state === 'not_checked' && !st.reason && <p>This rule needs no data, so the run does not check it.</p>}
        {st.state === 'data_missing' && !st.reason && <p>The run could not get the data this rule needs.</p>}
        {st.query && <p className="rs-query">Search query: <span className="mono">{st.query}</span></p>}
        {st.per_year && st.per_year.length > 0 && (
          <ul className="rs-years mono">
            {st.per_year.map((y) => (
              <li key={y.fy}>FY{y.fy}: {y.value === null ? 'Data missing' : `${Number(y.value).toLocaleString('en-US', { maximumFractionDigits: 2 })}${'unit' in y && y.unit ? ` ${y.unit}` : ''}`}</li>
            ))}
          </ul>
        )}
        {st.branches && st.branches.length > 0 && (
          <ul className="rs-branches">
            {st.branches.map((b, i) => (
              <li key={i}>
                <span className={`state state-${b.result === 'pass' || b.result === 'fail' || b.result === 'not_checked' ? b.result : 'data_missing'}`}>
                  {STATE_LABEL[(['pass', 'fail', 'not_checked', 'data_missing'].includes(b.result) ? b.result : 'data_missing') as RuleStateName]}
                </span>{' '}
                <span data-source-text>{b.text}</span>
              </li>
            ))}
          </ul>
        )}
        {src && <SourceLinks of={src} />}
      </div>
    </li>
  );
}
