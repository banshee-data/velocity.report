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

test("dismissed homepage consent reopens until accepted and stays closed when tiles are off", (t) => {
  const browserWindow = new EventTarget();
  const stored = new Map();
  browserWindow.localStorage = {
    getItem: (key) => stored.get(key),
    setItem: (key, value) => stored.set(key, value),
  };
  globalThis.window = browserWindow;
  const lifetime = new AbortController();
  t.after(() => {
    lifetime.abort();
    delete globalThis.window;
  });

  let focused;
  function button() {
    const attrs = new Map();
    return Object.assign(new EventTarget(), {
      type: "button",
      getAttribute: (name) => attrs.get(name),
      setAttribute: (name, value) => attrs.set(name, value),
      focus() {
        focused = this;
      },
      click() {
        this.dispatchEvent(new Event("click"));
      },
    });
  }
  const toggle = button();
  const accept = button();
  const dismiss = button();
  const disclosure = Object.assign(new EventTarget(), {
    querySelector: () => dismiss,
  });
  const calls = [];
  mountGoogleConsent({
    panel: { querySelector: () => disclosure },
    toggle,
    acceptButton: accept,
    revoke: null,
    clickThrough: true,
    available: true,
    setEnabled: (enabled) => calls.push(enabled),
    signal: lifetime.signal,
  });
  assert.equal(disclosure.hidden, false);
  dismiss.click();
  assert.equal(disclosure.hidden, true);
  assert.equal(focused, toggle);
  assert.equal(stored.has(GOOGLE_ACK_KEY), false);
  assert.deepEqual(calls, []);

  toggle.click();
  assert.equal(disclosure.hidden, false);
  assert.equal(focused, accept);
  assert.deepEqual(calls, []);
  accept.click();
  assert.equal(disclosure.hidden, true);
  assert.equal(stored.get(GOOGLE_ACK_KEY), GOOGLE_ACK_VERSION);

  toggle.click();
  assert.equal(disclosure.hidden, true);
  assert.equal(toggle.getAttribute("aria-expanded"), "false");
  assert.equal(toggle.getAttribute("aria-pressed"), "false");
  toggle.click();
  assert.equal(disclosure.hidden, true);
  assert.deepEqual(calls, [true, false, true]);
});
