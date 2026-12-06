'use client';
// Hero 1 (spec §2 Look): the picks as a split-flap departures board, adapted from the ui-feed.dev split-flap pattern.
// The server HTML already holds every final character. On load, and only when the visitor allows motion, each row's
// tiles flip through letters and settle row by row. Under prefers-reduced-motion nothing changes after load.
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useReducedMotion } from '@/components/site/motion';

export interface BoardRow { rank: number; ticker: string; name: string; category: string; mean: number }

const GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
const COLS = { rank: 2, ticker: 5, name: 14, category: 3, mean: 4 } as const;
const CAT_CODE: Record<string, string> = { 'Biotech/Pharma': 'BIO', 'AI-enhanced': 'AI', Growth: 'GRO', Value: 'VAL' };

const pad = (s: string, n: number, right = false) => (right ? s.slice(0, n).padStart(n, ' ') : s.slice(0, n).padEnd(n, ' '));
const cleanName = (s: string) => {
  const words = s.toUpperCase().replace(/[.,&]/g, '').replace(/\b(INC|CORP|CO|LTD|PLC)\b/g, '').trim().split(/\s+/);
  let out = '';
  for (const w of words) {
    const next = out ? `${out} ${w}` : w;
    if (next.length > COLS.name) break;
    out = next;
  }
  return out || words[0].slice(0, COLS.name);
};

function rowCells(r: BoardRow) {
  return {
    rank: pad(String(r.rank).padStart(2, '0'), COLS.rank),
    ticker: pad(r.ticker, COLS.ticker),
    name: pad(cleanName(r.name), COLS.name),
    category: pad(CAT_CODE[r.category] || r.category.toUpperCase(), COLS.category),
    mean: pad(r.mean.toFixed(2), COLS.mean, true),
  };
}

function Tiles({ text, settled }: { text: string; settled: number }) {
  // settled = how many leading characters already show their final glyph; the rest show a scrambled glyph.
  return (
    <span className="flap-group" aria-hidden="true">
      {[...text].map((ch, i) => {
        const shown = i < settled || ch === ' ' ? ch : GLYPHS[(i * 7 + settled * 13 + ch.charCodeAt(0)) % GLYPHS.length];
        return (
          <span key={`${i}${shown}`} className={`flap${ch === ' ' ? ' flap-blank' : ''}`} data-char={shown}>
            <span className="flap-ch">{shown === ' ' ? ' ' : shown}</span>
          </span>
        );
      })}
    </span>
  );
}

export function SplitFlapBoard({ rows, runDate }: { rows: BoardRow[]; runDate: string }) {
  const reduce = useReducedMotion();
  // progress[i] = settled characters in row i; Infinity = final. Start final so the server HTML is the end state.
  const [progress, setProgress] = useState<number[]>(() => rows.map(() => Infinity));

  useEffect(() => {
    if (reduce) { setProgress(rows.map(() => Infinity)); return; }
    const width = COLS.rank + COLS.ticker + COLS.name + COLS.category + COLS.mean;
    const start = performance.now();
    let raf = 0;
    const frame = (t: number) => {
      const el = t - start;
      const next = rows.map((_, i) => {
        const local = el - i * 90;
        if (local <= 0) return 0;
        const n = Math.floor(local / 22);
        return n >= width ? Infinity : n;
      });
      setProgress(next);
      if (next.some((n) => n !== Infinity)) raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [reduce, rows]);

  return (
    <div className="board" data-hero="split-flap" data-moving={progress.some((n) => n !== Infinity) ? '' : undefined}>
      <div className="board-head">
        <span>Picks</span>
        <span className="board-head-date">Run {runDate}</span>
      </div>
      <p className="board-key">Type: BIO is Biotech/Pharma, GRO is Growth, AI is AI-enhanced and VAL is Value.</p>
      <div className="board-cols" aria-hidden="true">
        <span className="c-rank">No</span>
        <span className="c-ticker">Ticker</span>
        <span className="c-name">Company</span>
        <span className="c-cat">Type</span>
        <span className="c-mean">Score</span>
      </div>
      <ol className="board-rows">
        {rows.map((r, i) => {
          const c = rowCells(r);
          let left = progress[i];
          const take = (n: number) => { const s = left; left = left === Infinity ? Infinity : Math.max(0, left - n); return s; };
          return (
            <li key={r.ticker}>
              <Link
                href={`/pick/${r.ticker}/`}
                data-pick={r.ticker}
                className="board-row"
                aria-label={`Rank ${r.rank}: ${r.ticker}, ${r.name}, ${r.category}, mean score ${r.mean.toFixed(2)} of 10. Open the evidence.`}
              >
                <span className="c-rank"><Tiles text={c.rank} settled={take(COLS.rank)} /></span>
                <span className="c-ticker"><Tiles text={c.ticker} settled={take(COLS.ticker)} /></span>
                <span className="c-name"><Tiles text={c.name} settled={take(COLS.name)} /></span>
                <span className="c-cat"><Tiles text={c.category} settled={take(COLS.category)} /></span>
                <span className="c-mean"><Tiles text={c.mean} settled={take(COLS.mean)} /></span>
              </Link>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
