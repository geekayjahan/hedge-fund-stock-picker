import { getLatestRun, getRules, STEP_NAMES, STEP_PROMPTS } from '@/lib/data';
import { KilnTimeline, type Stage } from '@/components/hero/KilnTimeline';
import type { Rule } from '@/lib/types';

export const metadata = { title: 'Method · Hedge Fund Stock Picker' };

const STAGE_TEXT: Record<number, string> = {
  1: 'Find 30 to 35 candidates, give each one category, then apply its category rules and the shared rules.',
  2: 'Check the story behind each survivor with the social-sentiment rule and the anti-hype filters.',
  3: 'Apply the short-term exclusions, then score nine criteria from 1 to 10 and keep the top 15.',
  4: 'Build one page per pick with the thesis, prices, ratios, five 10-K years, risks and catalysts.',
};

const BLOCK_NAME = (b: string) => b.toLowerCase().replace(/(^|[\s/(-])([a-z])/g, (m) => m.toUpperCase()).replace(/\bSec\b/, 'SEC').replace(/\bAi\b/, 'AI');

export default function MethodPage() {
  const run = getLatestRun();
  const rules = getRules();
  const stages: Stage[] = run.steps.map((s) => ({
    step: s.step, name: STEP_NAMES[s.step], prompt: STEP_PROMPTS[s.step], countIn: s.count_in, countOut: s.count_out,
    cuts: s.cuts.length, rules: rules.filter((r) => r.step === s.step).length, text: STAGE_TEXT[s.step],
  }));
  const groups: { step: number; block: string; rules: Rule[] }[] = [];
  for (const r of rules) {
    const g = groups.find((x) => x.step === r.step && x.block === r.block);
    if (g) g.rules.push(r); else groups.push({ step: r.step, block: r.block, rules: [r] });
  }

  return (
    <main className="wrap method">
      <header className="step-head">
        <p className="eyebrow">Method</p>
        <h1 className="page-title">Four steps, {rules.length} rules, and one reason for each cut.</h1>
        <p className="lede">
          The method comes from five written prompts. The site shows them as four steps: Step 1 joins prompt 1.a, which
          finds the candidates, and prompt 1.b, which screens them. The line below shows how many stocks remain in this run.
        </p>
      </header>

      <KilnTimeline stages={stages} universe={run.universe.length} />

      <section className="block">
        <h2 className="section-h">How a rule decides</h2>
        <dl className="defs">
          <div><dt><span className="state state-pass">Pass</span></dt><dd>The stock meets the rule. A judgement rule passes when no cited source shows a failure, and the search query is logged.</dd></div>
          <div><dt><span className="state state-fail">Fail</span></dt><dd>A cited figure or source shows that the stock breaks the rule. The stock leaves at that step, with the rule id, one sentence of reason and one source.</dd></div>
          <div><dt><span className="state state-not_checked">Not checked</span></dt><dd>The rule needs no data, or it does not apply to the stock by its own text. It does not pass and does not cut.</dd></div>
          <div><dt><span className="state state-data_missing">Data missing</span></dt><dd>A request failed, or the field or source does not exist. It does not pass and does not cut.</dd></div>
        </dl>
        <p className="muted">
          A rule with options passes when any option passes. Each candidate gets one category from the first test it meets:
          Biotech/Pharma by SIC code 2834, 2836 or 8731, then AI-enhanced when AI revenue is over 20%, then Growth when
          3-year revenue growth is over 25%. A candidate that meets none of them is Value.
        </p>
      </section>

      <section className="block">
        <h2 className="section-h">Every rule</h2>
        <p className="muted">
          Each rule shows its id, its text quoted word for word from the method, and a short gloss in plain words.
        </p>
        {groups.map((g) => (
          <div key={`${g.step}-${g.block}`} className="rule-group">
            <h3 className="rule-block">
              <span className="mono">Step {g.step}</span> {BLOCK_NAME(g.block)}
            </h3>
            <ul className="rules">
              {g.rules.map((r) => (
                <li key={r.id} id={r.id} data-rule={r.id} className="rule">
                  <div className="rule-meta">
                    <a href={`#${r.id}`} className="mono rule-id">{r.id}</a>
                    <span className="mono rule-tags">{r.category === 'shared' ? 'All categories' : r.category} · {r.kind} · data: {r.data_needed}</span>
                  </div>
                  <blockquote className="rule-text" data-rule-text>{r.text}</blockquote>
                  <p className="rule-plain" data-rule-plain>{r.plain}</p>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>
    </main>
  );
}
