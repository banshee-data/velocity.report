import assert from "node:assert/strict";
import test from "node:test";
import {
  GOOGLE_ACK_KEY,
  GOOGLE_ACK_VERSION,
  mountGoogleConsent,
} from "../scene-scenery.js";

test("revocation stops imagery and clears a staged survey's cached acknowledgment", (t) => {
  const browserWindow = new EventTarget();
  const stored = new Map([[GOOGLE_ACK_KEY, GOOGLE_ACK_VERSION]]);
  browserWindow.localStorage = {
    getItem: (key) => stored.get(key),
    removeItem: (key) => stored.delete(key),
  };
  globalThis.window = browserWindow;
  const lifetime = new AbortController();
  t.after(() => {
    lifetime.abort();
    delete globalThis.window;
  });

  function connectViewer(autoStart = true) {
    const toggle = Object.assign(new EventTarget(), { focus() {} });
    const revoke = new EventTarget();
    const dialog = Object.assign(new EventTarget(), {
      querySelector: () => new EventTarget(),
      showModal() {
        this.open = true;
      },
    });
    const calls = [];
    mountGoogleConsent({
      panel: { querySelector: () => dialog },
      toggle,
      revoke,
      available: true,
      autoStart,
      setEnabled: (enabled) => calls.push(enabled),
      signal: lifetime.signal,
    });
    return {
      calls,
      dialog,
      revoke,
      enable() {
        toggle.checked = true;
        toggle.dispatchEvent(new Event("change"));
      },
    };
  }

  const source = connectViewer();
  const staged = connectViewer(false);
  assert.deepEqual(source.calls, [true]);
  assert.deepEqual(staged.calls, []);

  source.revoke.dispatchEvent(new Event("click"));
  assert.equal(stored.has(GOOGLE_ACK_KEY), false);
  assert.deepEqual(source.calls, [true, false]);
  assert.deepEqual(staged.calls, [false]);
  assert.equal(staged.revoke.disabled, true);

  staged.enable();
  assert.equal(staged.dialog.open, true);
  assert.deepEqual(staged.calls, [false]);
});
