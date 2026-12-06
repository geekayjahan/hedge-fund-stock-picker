import type { Figure } from './types';

export function fmtUsd(v: number): string {
  const a = Math.abs(v);
  if (a >= 1e12) return `${(v / 1e12).toFixed(2)} T USD`;
  if (a >= 1e9) return `${(v / 1e9).toFixed(2)} B USD`;
  if (a >= 1e6) return `${(v / 1e6).toFixed(1)} M USD`;
  return `${v.toLocaleString('en-US', { maximumFractionDigits: 2 })} USD`;
}

export function fmtFigure(f: Figure): string {
  if (f.value === null || f.state === 'data_missing') return 'Data missing';
  const v = f.value;
  switch (f.unit) {
    case 'USD': return fmtUsd(v);
    case 'USD/share': return `${v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD`;
    case '%': return `${v.toFixed(1)}%`;
    case 'x': return `${v.toFixed(2)}x`;
    default: return `${v.toLocaleString('en-US', { maximumFractionDigits: 2 })}${f.unit ? ` ${f.unit}` : ''}`;
  }
}

export const titleCase = (s: string) =>
  s.toLowerCase().replace(/\b([a-z])/g, (m) => m.toUpperCase()).replace(/\bInc\b/g, 'Inc').replace(/\bCo\b/g, 'Co').replace(/\bCorp\b/g, 'Corp');
