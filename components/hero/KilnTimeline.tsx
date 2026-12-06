'use client';
// Hero 2 (spec §2 Look): the four steps as a staged firing program, adapted from the ui-feed.dev "kiln firing program"
// timeline pattern. The profile line is the real count of stocks left: it ramps down while Step 1 cuts and holds while a
// step cuts nothing. With motion allowed the line draws and each stage lights in turn; under reduced motion it is still.
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useReducedMotion } from '@/components/site/motion';

export interface Stage { step: number; name: string; prompt: string; countIn: number; countOut: number; cuts: number; rules: number; text: string }

export function KilnTimeline({ stages, universe }: { stages: Stage[]; universe: number }) {
  const reduce = useReducedMotion();
  const [play, setPlay] = useState(false);
  useEffect(() => { if (!reduce) setPlay(true); }, [reduce]);

  // Profile: x 0..400, y 10..110 (count universe at top, 0 at bottom). Each stage is a ramp for its cuts, then a hold.
  const W = 400;
  const seg = W / stages.length;
  const y = (n: number) => 12 + (1 - n / universe) * 96;
  const pts: string[] = [`0,${y(universe)}`];
  stages.forEach((s, i) => {
    const x0 = i * seg;
    pts.push(`${x0 + seg * 0.15},${y(s.countIn)}`, `${x0 + seg * 0.55},${y(s.countOut)}`, `${x0 + seg},${y(s.countOut)}`);
  });

  return (
    <div className="kiln" data-hero="kiln-timeline" data-play={play ? '' : undefined}>
      <svg viewBox={`0 0 ${W} 120`} preserveAspectRatio="none" className="kiln-svg" aria-hidden="true">
        {stages.map((_, i) => <line key={i} x1={i * seg} x2={i * seg} y1="4" y2="116" className="kiln-div" />)}
        <polyline points={pts.join(' ')} className="kiln-line" />
      </svg>
      <ol className="kiln-stages">
        {stages.map((s, i) => (
          <li key={s.step} className="kiln-stage" style={{ ['--i' as string]: i }}>
            <Link href={`/step/${s.step}/`} className="kiln-card">
              <span className="eyebrow">Step {s.step} · {s.prompt}</span>
              <span className="kiln-name">{s.name}</span>
              <span className="kiln-count mono">{s.countIn} in, {s.cuts} cut, {s.countOut} continue</span>
              <span className="kiln-text">{s.text}</span>
              <span className="kiln-rules mono">{s.rules ? `${s.rules} rules` : 'Builds the pick pages'}</span>
            </Link>
          </li>
        ))}
      </ol>
    </div>
  );
}
