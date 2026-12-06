// Preload for `node checks/quick.mjs --rebuild-stale` (E30): moves the clock by FAKE_CLOCK_SHIFT_MS so a real
// `next build` sees a later system date. Used only by the check, never by the site.
const shift = Number(process.env.FAKE_CLOCK_SHIFT_MS || 0);
if (shift) {
  const Real = Date;
  const realNow = Real.now.bind(Real);
  Real.now = () => realNow() + shift;
  globalThis.Date = new Proxy(Real, {
    construct(target, args, newTarget) { return Reflect.construct(target, args.length ? args : [realNow() + shift], newTarget); },
    apply(target, self, args) { return new target(realNow() + shift).toString(); },
  });
}
