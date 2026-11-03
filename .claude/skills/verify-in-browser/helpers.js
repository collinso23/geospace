// Test-tab helpers for the verify-in-browser skill. Pass this whole file to javascript_tool in
// the TEST tab (never the operator's); it installs window.__t. Points are viewport pixels.
(() => {
  const canvas = () => document.querySelector('canvas');
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const tick = () => window.geometrica?.getView()?.tick ?? 0;

  // Everything goes to the canvas, as with pointer capture; it bubbles on to window's listeners.
  // (A release elsewhere is a click on a HUD panel, which the game ignores.)
  function pointer(type, pt, { button = 0, shift = false } = {}) {
    const target = canvas();
    const init = {
      bubbles: true, cancelable: true, composed: true, pointerId: 1, pointerType: 'mouse', isPrimary: true,
      clientX: pt.x, clientY: pt.y, button: type === 'pointermove' ? -1 : button,
      buttons: type === 'pointerup' ? 0 : 1 << [0, 2, 1, 3, 4][button], shiftKey: shift,
    };
    target.dispatchEvent(new PointerEvent(type, init));
    if (type !== 'pointermove') target.dispatchEvent(new MouseEvent(type.replace('pointer', 'mouse'), init));
  }

  window.__t = {
    /** A ship's or sighting's point on screen, from the client's own (masked) frame. */
    screenOf: (id) => window.__geoDebug.screenOf(id),

    async click(pt, opts = {}) {
      pointer('pointerdown', pt, opts);
      await sleep(30);
      pointer('pointerup', pt, opts);
      return true;
    },

    /** Press at `from`, move to `to` in steps, release: box-select with button 0, orbit with 2. */
    async drag(from, to, { steps = 12, ...opts } = {}) {
      pointer('pointerdown', from, opts);
      for (let i = 1; i <= steps; i++) {
        await sleep(16);
        pointer('pointermove', { x: from.x + ((to.x - from.x) * i) / steps, y: from.y + ((to.y - from.y) * i) / steps }, opts);
      }
      await sleep(16);
      pointer('pointerup', to, opts);
      return true;
    },

    /** Wait n game ticks, up to 40 s. */
    async waitTicks(n) {
      const goal = tick() + n;
      return this.until(() => tick() >= goal);
    },

    /** Wait until fn() is true, up to 40 s (a script call stops at 45). Call again if ok is false. */
    async until(fn, { ms = 40000 } = {}) {
      const started = Date.now();
      while (Date.now() - started < ms) {
        try {
          if (await fn()) return { ok: true, tick: tick(), ms: Date.now() - started };
        } catch {
          /* not ready yet */
        }
        await sleep(100);
      }
      return { ok: false, tick: tick(), ms: Date.now() - started };
    },
  };
  return 'window.__t ready: screenOf, click, drag, waitTicks, until';
})();
