import Link from 'next/link';
import { getLatestRun, STEP_NAMES } from '@/lib/data';
import { SplitFlapBoard, type BoardRow } from '@/components/hero/SplitFlapBoard';

export default function Home() {
  const run = getLatestRun();
  const universe = run.universe.length;
  const funnel = [
    { key: 'universe', label: 'Universe', sub: 'Candidates', count: universe, cut: 0, href: '/step/1/' },
    ...run.steps.map((s) => ({
      key: `step-${s.step}`,
      label: `Step ${s.step}`,
      sub: STEP_NAMES[s.step],
      count: s.count_out,
      cut: s.cuts.length,
      href: `/step/${s.step}/`,
    })),
  ];
  const rows: BoardRow[] = [...run.picks]
    .sort((a, b) => a.rank - b.rank)
    .map((p) => ({ rank: p.rank, ticker: p.ticker, name: p.name, category: p.category, mean: p.scores.mean }));

  return (
    <main className="wrap landing">
      <section className="landing-intro">
        <p className="eyebrow" data-testid="run-date">
          Run date <time dateTime={run.run_date}>{run.run_date}</time>
        </p>
        <h1 className="page-title">
          {run.picks.length} picks from {universe} US-listed companies, with the reason for every cut.
        </h1>
        <p className="lede">
          A written method screens the companies in four steps. Each cut names the rule that failed and links to its source.
          Open a pick to see its scores, its filings and the evidence behind each number.
        </p>

        <ol className="funnel" data-testid="funnel" aria-label="Funnel counts per step">
          {funnel.map((f) => (
            <li key={f.key} data-funnel-step={f.key} data-count={f.count}>
              <Link href={f.href} className="funnel-row">
                <span className="funnel-label">
                  <span className="mono funnel-step">{f.label}</span>
                  <span className="funnel-sub">{f.sub}</span>
                </span>
                <span className="funnel-bar" aria-hidden="true">
                  <span style={{ width: `${(f.count / universe) * 100}%` }} />
                </span>
                <span className="mono funnel-count">{f.count}</span>
                <span className="mono funnel-cut">{f.cut ? `${f.cut} cut` : f.key === 'universe' ? '' : 'no cuts'}</span>
              </Link>
            </li>
          ))}
        </ol>
        <p className="funnel-note">
          Each count equals the count above it minus the cuts at that step. Select a step to see every cut and the rule behind it.
        </p>
      </section>

      <section className="landing-board" data-testid="board" aria-label="Picks board">
        <SplitFlapBoard rows={rows} runDate={run.run_date} />
        <p className="board-note">
          Picks are ranked by their mean score on the nine Step 3 criteria. Select a row to open the pick and its sources.
        </p>
      </section>
    </main>
  );
}
