// Build-time staleness (spec §3 Data reliability): a run more than 30 days before the build date is stale.
// Plain .mjs so the site and checks/quick.mjs share one implementation.
const DAY = 864e5;
const utcDay = (d) => Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());

export function staleness(runDate, now = new Date()) {
  const [y, m, d] = runDate.split('-').map(Number);
  const days = Math.floor((utcDay(now) - Date.UTC(y, m - 1, d)) / DAY);
  return { days, stale: days > 30, label: `Data as of ${runDate}, ${days} days old` };
}
