// A figure with its value, source links and as-of date (spec §1 Figure, Cited). A data_missing figure says so and
// gives the reason; it carries no number and is not marked as a figure.
import { SourceLinks } from './Source';
import { sentence } from './RuleState';
import { fmtFigure } from '@/lib/format';
import type { Figure } from '@/lib/types';

export function Fig({ f, name, label, kind, showReason = true, asOfLabel }: { f: Figure; name: string; label?: string; kind?: string; showReason?: boolean; asOfLabel?: string }) {
  if (!f || f.value === null || f.state === 'data_missing') {
    return (
      <span className="fig fig-missing" data-missing-figure={name}>
        {label && <span className="fig-label">{label}</span>}
        <span className="state state-data_missing">Data missing</span>
        {showReason && f?.reason && <span className="fig-reason" data-source-text>{sentence(f.reason)}</span>}
      </span>
    );
  }
  return (
    <span className="fig" data-figure={name} data-kind={kind} data-state="ok">
      {label && <span className="fig-label">{label}</span>}
      <span className="fig-val mono">{fmtFigure(f)}</span>
      <SourceLinks of={f} kindLabel={asOfLabel} />
    </span>
  );
}
