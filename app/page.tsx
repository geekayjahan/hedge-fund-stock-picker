import { getLatestRun } from '@/lib/data';

export default function Home() {
  const run = getLatestRun();
  return (
    <main className="wrap">
      <p data-testid="run-date">Run date <span className="mono">{run.run_date}</span></p>
    </main>
  );
}
