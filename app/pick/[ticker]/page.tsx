import Link from 'next/link';
import { getLatestRun } from '@/lib/data';
import { Fig } from '@/components/site/Fig';
import { SourceLinks } from '@/components/site/Source';
import { Seismograph, type SeriesPoint, type FilingEvent } from '@/components/hero/Seismograph';
import { titleCase } from '@/lib/format';
import type { Claim } from '@/lib/types';

export const dynamicParams = false;
export function generateStaticParams() {
  return getLatestRun().picks.map((p) => ({ ticker: p.ticker }));
}
export async function generateMetadata({ params }: { params: Promise<{ ticker: string }> }) {
  const { ticker } = await params;
  return { title: `${ticker} · Hedge Fund Stock Picker` };
}

const RATIOS: [string, string][] = [
  ['pe', 'P/E'], ['pb', 'P/B'], ['peg', 'PEG'], ['roic', 'ROIC'],
  ['net_debt_ebitda', 'Net debt / EBITDA'], ['rule_of_40', 'Rule of 40'], ['adv', 'Average daily volume'],
];
const WINDOWS: [Claim['window'], string][] = [['0-12m', '0 to 12 months'], ['1-3y', '1 to 3 years'], ['3y+', '3 years or more']];
const ts = (d: string) => Date.parse(`${d}T00:00:00Z`);

export default async function PickPage({ params }: { params: Promise<{ ticker: string }> }) {
  const { ticker } = await params;
  const run = getLatestRun();
  const p = run.picks.find((x) => x.ticker === ticker)!;
  const fin = [...p.financials].sort((a, b) => a.fy - b.fy);
  const years = fin.map((f) => f.fy).join(',');
  const v = (x: { value: number | null; state?: string }) => (x && x.state !== 'data_missing' && typeof x.value === 'number' ? x.value : null);
  const series: SeriesPoint[] = fin.map((f) => ({
    t: ts(f.period_end), fy: f.fy,
    revenue: v(f.revenue), gross: v(f.gross_margin), operating: v(f.operating_margin), net: v(f.net_margin),
  }));
  const events: FilingEvent[] = fin.map((f) => ({ t: ts(f.filed), label: `10-K for FY${f.fy} filed ${f.filed}` }));
  const sorted = [...run.picks].sort((a, b) => a.rank - b.rank);
  const i = sorted.findIndex((x) => x.ticker === ticker);
  const prev = sorted[i - 1];
  const next = sorted[i + 1];

  return (
    <main className="wrap pick">
      <p className="crumbs mono">
        <Link href="/">Picks</Link> / {p.ticker}
      </p>

      <header className="pick-head">
        <div>
          <p className="eyebrow">Pick {p.rank} of {run.picks.length} · {p.category}</p>
          <h1 className="page-title"><span className="mono pick-ticker">{p.ticker}</span> {titleCase(p.name)}</h1>
        </div>
        <div className="pick-mean">
          <span className="eyebrow">Mean score</span>
          <span className="mono pick-mean-val">{p.scores.mean.toFixed(2)}</span>
          <span className="muted small">of 10, over nine criteria</span>
        </div>
      </header>

      <section className="thesis">
        <h2 className="eyebrow">Investment thesis</h2>
        <p data-testid="thesis" data-source-text className="thesis-text">{p.thesis.text}</p>
        <div className="thesis-src">{p.thesis.sources.map((s, k) => <SourceLinks key={k} of={s} />)}</div>
      </section>

      <section className="block">
        <h2 className="section-h">Price and ratios</h2>
        <p className="muted">
          The price is the official close on {p.price.as_of}, the last trading day on or before the run date. Two public
          quote pages must agree within 0.5%, and both are linked. Each ratio links to its SEC filing and its price pages.
        </p>
        <div className="figs">
          <Fig f={p.price} name="price" kind="price" label="Close price" />
          <Fig f={p.market_cap} name="market_cap" label="Market cap" />
          <Fig f={p.range_52w.low} name="low_52w" kind="price" label="52-week low" asOfLabel="as of" />
          <Fig f={p.range_52w.high} name="high_52w" kind="price" label="52-week high" asOfLabel="as of" />
          <Fig f={p.beta} name="beta" label="Beta" />
          {RATIOS.map(([k, label]) => (
            <div key={k} className="fig-wrap">
              <Fig f={p.ratios[k]} name={k} label={label} />
              {p.ratios[k]?.formula && p.ratios[k].state !== 'data_missing' && <span className="fig-formula mono">{p.ratios[k].formula}</span>}
            </div>
          ))}
        </div>
      </section>

      <section className="block">
        <h2 className="section-h">Step 3 scores</h2>
        <ol className="scores">
          {p.scores.criteria.map((c) => (
            <li key={c.name} data-score={c.name} data-value={c.score}>
              <div className="score-top">
                <span className="score-name">{c.name}</span>
                <span className="score-meter" aria-hidden="true">
                  {Array.from({ length: 10 }, (_, k) => <span key={k} className={k < c.score ? 'on' : ''} />)}
                </span>
                <span className="mono score-val">{c.score}<span className="muted">/10</span></span>
              </div>
              <p className="score-why" data-source-text>{c.sentence}</p>
              {c.source && <SourceLinks of={c.source} />}
            </li>
          ))}
        </ol>
      </section>

      <section className="block">
        <h2 className="section-h">Five fiscal years from the 10-K filings</h2>
        <p className="muted">
          Each point is a fiscal year end. Each dashed mark is the date the 10-K for that year was filed with the SEC.
        </p>
        <div className="charts">
          <figure className="chart" data-chart="revenue" data-years={years}>
            <figcaption className="eyebrow">Annual revenue, USD</figcaption>
            <Seismograph
              title={`${p.ticker} annual revenue for fiscal years ${years.replace(/,/g, ', ')}`}
              series={series} events={events} unit="USD"
              traces={[{ key: 'revenue', label: 'Revenue', accent: true }]}
            />
          </figure>
          <figure className="chart" data-chart="margins" data-years={years}>
            <figcaption className="eyebrow">Gross, operating and net margin, %</figcaption>
            <Seismograph
              title={`${p.ticker} gross, operating and net margin for fiscal years ${years.replace(/,/g, ', ')}`}
              series={series} events={events} unit="%"
              traces={[
                { key: 'gross', label: 'Gross margin' },
                { key: 'operating', label: 'Operating margin', dash: '6 3' },
                { key: 'net', label: 'Net margin', accent: true },
              ]}
            />
            <p className="legend mono">
              <span className="lg lg-gross">Gross</span>
              <span className="lg lg-op">Operating</span>
              <span className="lg lg-net">Net</span>
            </p>
          </figure>
        </div>

        <ol className="events" aria-label="10-K filings">
          {[...fin].reverse().map((f) => (
            <li key={f.fy} className="event">
              <div className="event-when mono">
                <span className="event-fy">FY{f.fy}</span>
                <a href={f.filing_url} target="_blank" rel="noopener noreferrer">10-K filed {f.filed}</a>
              </div>
              <div className="event-figs">
                <Fig f={f.revenue} name={`revenue_${f.fy}`} label="Revenue" showReason={false} />
                <Fig f={f.gross_margin} name={`gross_margin_${f.fy}`} label="Gross margin" showReason={false} />
                <Fig f={f.operating_margin} name={`operating_margin_${f.fy}`} label="Operating margin" showReason={false} />
                <Fig f={f.net_margin} name={`net_margin_${f.fy}`} label="Net margin" showReason={false} />
              </div>
            </li>
          ))}
        </ol>
      </section>

      <div className="two-col block">
        <section>
          <h2 className="section-h">Risks</h2>
          <ul className="claims" data-testid="risks">
            {p.risks.map((r, k) => (
              <li key={k}><p data-source-text>{r.text}</p><SourceLinks of={r} /></li>
            ))}
          </ul>
        </section>
        <section>
          <h2 className="section-h">Catalysts</h2>
          {WINDOWS.map(([w, label]) => {
            const cs = p.catalysts.filter((c) => c.window === w);
            if (!cs.length) return null;
            return (
              <div key={w} className="window">
                <h3 className="eyebrow">{label}</h3>
                <ul className="claims">
                  {cs.map((c, k) => (
                    <li key={k} data-window={w}><p data-source-text>{c.text}</p><SourceLinks of={c} /></li>
                  ))}
                </ul>
              </div>
            );
          })}
        </section>
      </div>

      <nav className="pick-nav mono" aria-label="Other picks">
        {prev ? <Link href={`/pick/${prev.ticker}/`}>Previous pick: {prev.ticker}</Link> : <span />}
        {next ? <Link href={`/pick/${next.ticker}/`}>Next pick: {next.ticker}</Link> : <span />}
      </nav>
    </main>
  );
}
