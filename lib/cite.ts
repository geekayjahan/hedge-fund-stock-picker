// Citation helpers: every figure shows its source links and as-of date (spec §1 Cited).
import type { Citation, Figure } from './types';

export interface Cite { urls: string[]; asOf: string | null; kind: string | null }

const linksOf = (c: Citation | null | undefined): string[] =>
  c ? [c.source_url, ...(c.source_urls || [])].filter((u): u is string => !!u) : [];

/** Links and as-of date of a figure; derived figures gather the links of their inputs. */
export function citeOf(f: Figure | Citation | null | undefined): Cite {
  if (!f) return { urls: [], asOf: null, kind: null };
  const urls = new Set(linksOf(f));
  const fig = f as Figure;
  let asOf = f.as_of || null;
  let kind: string | null = f.as_of_kind || null;
  if (fig.inputs) {
    for (const inp of Object.values(fig.inputs)) {
      const c = citeOf(inp);
      c.urls.forEach((u) => urls.add(u));
      if (!asOf && c.asOf) { asOf = c.asOf; kind = c.kind; }
    }
  }
  return { urls: [...urls], asOf, kind };
}

export function host(u: string): string {
  try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; }
}

export const KIND_LABEL: Record<string, string> = {
  period_end: 'period end', quote_date: 'close of', published: 'published', retrieved: 'retrieved',
};
