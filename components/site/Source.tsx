// One source link with its as-of date. Every figure and claim on the site renders through this.
import { citeOf, host, KIND_LABEL } from '@/lib/cite';
import type { Citation, Figure } from '@/lib/types';

export function SourceLinks({ of, compact = false, kindLabel }: { of: Figure | Citation | null | undefined; compact?: boolean; kindLabel?: string }) {
  const c = citeOf(of);
  if (!c.urls.length && !c.asOf) return null;
  // When several links share a host (for example four quarterly SEC filings), number them so each stays distinct.
  const hosts = c.urls.map(host);
  const seen: Record<string, number> = {};
  const labels = hosts.map((h) => {
    if (hosts.filter((x) => x === h).length < 2) return h;
    seen[h] = (seen[h] || 0) + 1;
    return `${h} ${seen[h]}`;
  });
  return (
    <span className="src">
      {c.urls.map((u, i) => (
        <a key={u + i} href={u} target="_blank" rel="noopener noreferrer" className="src-link">
          {labels[i]}
        </a>
      ))}
      {c.asOf && (
        <span className="src-date" data-asof>
          {compact ? '' : `${kindLabel || KIND_LABEL[c.kind || ''] || 'as of'} `}
          {c.asOf}
        </span>
      )}
    </span>
  );
}
