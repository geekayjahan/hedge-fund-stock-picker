// Preload for `node checks/quick.mjs --rebuild-stale` (E30): shifts Date by FAKE_CLOCK_SHIFT_MS so a real
// `next build` sees a later system date. Used only by the check, never by the site.
const shift = Number(process.env.FAKE_CLOCK_SHIFT_MS || 0);
if (shift) {
  const Real = Date;
  class Shifted extends Real {
    constructor(...a) { if (a.length) super(...a); else super(Real.now() + shift); }
    static now() { return Real.now() + shift; }
  }
  globalThis.Date = Shifted;
}
