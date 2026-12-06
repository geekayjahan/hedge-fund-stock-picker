import type { ReactNode } from 'react';
import Link from 'next/link';
import { Source_Serif_4, JetBrains_Mono } from 'next/font/google';
import { getLatestRun, getStaleness } from '@/lib/data';
import './globals.css';

const serif = Source_Serif_4({ subsets: ['latin'], variable: '--font-source-serif', display: 'swap' });
const mono = JetBrains_Mono({ subsets: ['latin'], variable: '--font-jetbrains', display: 'swap' });

export const metadata = {
  title: 'Hedge Fund Stock Picker',
  description: 'How one stock-picking method narrows a universe of US-listed companies to a cited shortlist.',
};

const NAV = [
  { href: '/', label: 'Picks' },
  { href: '/step/1/', label: 'Step 1' },
  { href: '/step/2/', label: 'Step 2' },
  { href: '/step/3/', label: 'Step 3' },
  { href: '/step/4/', label: 'Step 4' },
  { href: '/method/', label: 'Method' },
];

export default function RootLayout({ children }: { children: ReactNode }) {
  const run = getLatestRun();
  const stale = getStaleness();
  return (
    <html lang="en" className={`${serif.variable} ${mono.variable}`}>
      <body>
        <div className="notice-bar" data-testid="notice">
          <div className="wrap notice-inner">
            <p>
              <strong>Not investment advice:</strong> this site shows how one research method ran on one date.
              Prices are closes from the run date, not live prices.
            </p>
            {stale.stale && (
              <p className="stale" data-testid="stale">{stale.label}</p>
            )}
          </div>
        </div>
        <header className="wrap site-head">
          <Link href="/" className="brand">
            <span className="brand-mark" aria-hidden="true" />
            <span>Hedge Fund Stock Picker</span>
          </Link>
          <nav aria-label="Site" className="site-nav">
            {NAV.map((n) => (
              <Link key={n.href} href={n.href}>{n.label}</Link>
            ))}
          </nav>
        </header>
        {children}
        <footer className="wrap site-foot">
          <p>
            This page shows the run of{' '}
            <time dateTime={run.run_date}>
              {new Date(`${run.run_date}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })}
            </time>
            . Statement figures come from SEC filings, and each price is
            checked against two public quote pages. Each figure links to its source.
          </p>
        </footer>
      </body>
    </html>
  );
}
