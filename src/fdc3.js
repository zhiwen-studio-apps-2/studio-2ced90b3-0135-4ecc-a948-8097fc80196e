/** FDC3 wiring — window.fdc3 only, every use guarded. */

/**
 * Registers an instrument context listener. This widget is a pure consumer:
 * it never broadcasts, so it cannot create context loops.
 * @param {(ctx: {id?: {ticker?: unknown, BBG?: unknown}}) => void} onInstrument
 */
export function initFdc3(onInstrument) {
  if (typeof window.fdc3 === 'undefined') return;
  try {
    window.fdc3.addContextListener('fdc3.instrument', (context) => {
      try {
        onInstrument(context);
      } catch {
        // inner catch — callback errors must not break the widget
      }
    });
  } catch {
    // registration failed — widget remains usable without interop
  }
}
