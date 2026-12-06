'use client';
// The one reduced-motion switch every hero piece reads (spec §2 Look). It starts as "reduce" so the server HTML and
// the first client render show each hero's final state; motion starts only once the browser says it is allowed.
import { useEffect, useState } from 'react';

export function useReducedMotion(): boolean {
  const [reduce, setReduce] = useState(true);
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduce(mq.matches);
    const on = () => setReduce(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return reduce;
}
