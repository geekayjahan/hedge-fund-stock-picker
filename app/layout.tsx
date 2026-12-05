import type { ReactNode } from 'react';
import './globals.css';

export const metadata = { title: 'Hedge Fund Stock Picker' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="bg-paper text-ink">
        {children}
        <footer className="p-4 text-sm text-muted">Not investment advice.</footer>
      </body>
    </html>
  );
}
