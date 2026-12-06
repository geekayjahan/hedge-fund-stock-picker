// Build-time loader (spec §3 Site input, §1 Run). Server components call these during `next build`; the browser never
// fetches a run file. Only the newest runs/YYYY-MM-DD.json is read; older files stay in the repo, unread and unlinked.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { staleness } from './stale.mjs';
import type { Rule, Run } from './types';

const ROOT = process.cwd();
let runCache: Run | null = null;
let rulesCache: Rule[] | null = null;

export function newestRunFile(): string {
  const files = readdirSync(join(ROOT, 'runs')).filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort();
  if (!files.length) throw new Error('no run file in runs/');
  return files[files.length - 1];
}

export function getLatestRun(): Run {
  if (!runCache) runCache = JSON.parse(readFileSync(join(ROOT, 'runs', newestRunFile()), 'utf8')) as Run;
  return runCache;
}

export function getRules(): Rule[] {
  if (!rulesCache) rulesCache = (JSON.parse(readFileSync(join(ROOT, 'rules.json'), 'utf8')) as { rules: Rule[] }).rules;
  return rulesCache;
}

export function getRule(id: string): Rule | undefined {
  return getRules().find((r) => r.id === id);
}

export function getStaleness() {
  return staleness(getLatestRun().run_date, new Date());
}

export const STEP_NAMES: Record<number, string> = { 1: 'Screening', 2: 'Narrative', 3: 'Due diligence', 4: 'Dashboards' };
export const STEP_PROMPTS: Record<number, string> = { 1: 'Prompts 1.a and 1.b', 2: 'Prompt 2', 3: 'Prompt 3', 4: 'Prompt 4' };
