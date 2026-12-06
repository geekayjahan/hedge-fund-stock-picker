// Preload for `node checks/quick.mjs --rebuild-stale` (E30): moves the clock so a real `next build` sees a later
// system date. The shift in milliseconds is a command-line argument, the query of this module's URL:
//   node --import file:///…/checks/fake-clock.mjs?shift=2678400000 node_modules/next/dist/bin/next build
// Used only by the check, never by the site. It reads no environment variable.
const shift = Number(new URL(import.meta.url).searchParams.get('shift') || 0);
if (shift) {
  const Real = Date;
  const realNow = Real.now.bind(Real);
  Real.now = () => realNow() + shift;
  globalThis.Date = new Proxy(Real, {
    construct(target, args, newTarget) { return Reflect.construct(target, args.length ? args : [realNow() + shift], newTarget); },
    apply(target, self, args) { return new target(realNow() + shift).toString(); },
  });
}
