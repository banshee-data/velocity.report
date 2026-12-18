import assert from "node:assert/strict";
import test from "node:test";
import { createControllerDiagnostic } from "../sf-controller-diagnostic.js";

function controller({
  index = 0,
  mapping = "standard",
  left = 0,
  right = 0,
  stick = 0,
  x = false,
  y = false,
} = {}) {
  const buttons = Array.from({ length: 17 }, () => ({
    value: 0,
    pressed: false,
  }));
  buttons[2].pressed = x;
  buttons[3].pressed = y;
  buttons[6].value = left;
  buttons[7].value = right;
  return {
    id: "Xbox Wireless Controller",
    index,
    connected: true,
    mapping,
    buttons,
    axes: [stick, 0],
  };
}

function fixture() {
  let reads = 0;
  const device = { slots: [], error: null };
  const diagnostic = createControllerDiagnostic(() => {
    reads++;
    if (device.error) throw device.error;
    return device.slots;
  });
  const sample = (at, changes = {}) =>
    diagnostic.sample({
      at,
      secure: true,
      supported: true,
      visible: true,
      focused: true,
      presentation: "Browser tab",
      ...changes,
    });
  return {
    device,
    diagnostic,
    sample,
    get reads() {
      return reads;
    },
  };
}

test("distinguishes an unseen controller, a dropped API entry and a browser disconnect event", () => {
  const { device, diagnostic, sample } = fixture();
  assert.equal(sample(0).code, "GP-01");
  const pad = controller();
  device.slots = [null, pad];
  assert.equal(sample(10).code, "GP-00");
  device.slots = [];
  const missing = sample(20);
  assert.equal(missing.code, "GP-03");
  assert.equal(missing.device.id, pad.id);
  assert.equal(missing.reported, 0);
  assert.equal(sample(30).dropped, 1);

  device.slots = [pad];
  const returned = sample(40);
  assert.equal(returned.code, "GP-00");
  assert.deepEqual(returned.loss, { at: 20, code: "GP-03" });
  assert.equal(returned.recovered, 1);

  diagnostic.event("disconnect", pad, 50);
  device.slots = [];
  const disconnected = sample(60);
  assert.equal(disconnected.code, "GP-02");
  assert.equal(disconnected.dropped, 2);
  assert.deepEqual(disconnected.loss, { at: 50, code: "GP-02" });
  assert.ok(
    disconnected.events.some(({ summary }) =>
      summary.includes("Disconnect event"),
    ),
  );
  assert.ok(disconnected.events.length <= 8);
});

test("pauses while hidden or unfocused without counting a dropout and restarts with the same device", () => {
  const f = fixture();
  const pad = controller();
  f.device.slots = [pad];
  f.sample(0);
  f.diagnostic.startCheck(1);
  const hidden = f.sample(10, { visible: false, focused: false });
  assert.equal(hidden.code, "GP-04");
  assert.equal(hidden.reported, null);
  assert.equal(hidden.detail, "Tab hidden");
  assert.equal(hidden.check.state, "interrupted");
  assert.deepEqual(hidden.device.id, pad.id);
  assert.equal(
    f.sample(20, { focused: false }).detail,
    "Tab visible, focus lost",
  );
  assert.equal(f.reads, 1);
  const resumed = f.sample(30, { presentation: "Fullscreen" });
  assert.equal(resumed.code, "GP-00");
  assert.equal(resumed.dropped, 0);
  assert.equal(resumed.recovered, 0);
  assert.ok(
    resumed.events.some(
      ({ summary }) => summary === "Display changed to Fullscreen",
    ),
  );
});

test("reports environment and API errors separately from a controller dropout", () => {
  const f = fixture();
  assert.equal(f.sample(0, { secure: false }).code, "GP-06");
  assert.equal(f.sample(10, { supported: false }).code, "GP-07");
  assert.equal(f.reads, 0);
  f.device.slots = [controller()];
  f.sample(20);
  f.device.error = new DOMException("Gamepad access denied", "SecurityError");
  const failed = f.sample(30);
  assert.equal(failed.code, "GP-08");
  assert.equal(failed.detail, "SecurityError");
  assert.equal(failed.reported, null);
  f.device.error = null;
  const resumed = f.sample(40);
  assert.equal(resumed.code, "GP-00");
  assert.equal(resumed.loss, null);
  assert.equal(resumed.dropped, 0);
});

test("shows raw data for an unrecognised layout and prefers standard input when it appears", () => {
  const { device, sample } = fixture();
  const other = controller({ mapping: "" });
  device.slots = [other];
  assert.equal(sample(0).code, "GP-05");
  assert.equal(sample(1).raw, other);
  assert.equal(sample(1).reading, null);
  const standard = controller({
    index: 1,
    left: 0.76,
    right: 0.24,
    stick: -0.46,
    x: true,
  });
  device.slots = [other, standard];
  const view = sample(2);
  assert.equal(view.code, "GP-00");
  assert.equal(view.device.index, 1);
  assert.equal(view.dropped, 0);
  assert.equal(view.recovered, 0);
  assert.deepEqual(view.reading, [0.76, 0.24, -0.46]);
  assert.deepEqual(view.face, [true, false]);
});

test("checks each input independently and does not mark idle time as a failure", () => {
  const { device, diagnostic, sample } = fixture();
  device.slots = [controller()];
  assert.equal(sample(30_000).check, null);
  diagnostic.startCheck(30_100);
  device.slots = [controller({ left: 0.76, right: 1, stick: -0.46 })];
  sample(30_200);
  const passed = sample(42_100).check;
  assert.equal(passed.state, "passed");
  assert.deepEqual(passed.fractional, [true, false]);
  assert.deepEqual(passed.min, [0, 0, -0.46]);

  device.slots = [controller()];
  sample(42_200);
  diagnostic.startCheck(43_000);
  device.slots = [controller({ right: 0.24 })];
  const partial = sample(55_000).check;
  assert.equal(partial.state, "incomplete");
  assert.deepEqual(partial.missing, ["LT", "stick X"]);
});

test("interrupts input checks on a disconnect even when the same slot returns before the next poll", () => {
  const { device, diagnostic, sample } = fixture();
  const pad = controller();
  device.slots = [pad];
  sample(0);
  diagnostic.startCheck(10);
  diagnostic.event("disconnect", pad, 20);
  diagnostic.event("connect", pad, 30);
  const returned = sample(40);
  assert.equal(returned.code, "GP-00");
  assert.equal(returned.check.state, "interrupted");
  assert.equal(returned.dropped, 1);
  assert.equal(returned.recovered, 1);
});

test("interrupts a check when the selected controller changes without a dropout", () => {
  const { device, diagnostic, sample } = fixture();
  const first = controller();
  const second = controller({ index: 1 });
  device.slots = [first, second];
  assert.equal(sample(0).device.index, 0);
  diagnostic.startCheck(10);
  first.buttons[6].value = 0.76;
  sample(20);

  first.mapping = "";
  second.buttons[7].value = 0.24;
  second.axes[0] = -0.46;
  const switched = sample(30);
  const stateAtSwitch = switched.check.state;
  const expired = sample(12_010);
  assert.equal(expired.check.state, "interrupted");
  assert.equal(stateAtSwitch, "interrupted");
  assert.equal(switched.device.index, 1);
  assert.equal(expired.check.controller.index, 0);
  assert.equal(switched.code, "GP-00");
  assert.equal(switched.reported, 2);
  assert.equal(switched.dropped, 0);
  assert.equal(switched.recovered, 0);
  assert.equal(switched.loss, null);
  assert.deepEqual(switched.check.max, [0.76, 0, 0]);
  assert.deepEqual(switched.check.min, [0, 0, 0]);
  assert.deepEqual(switched.check.missing, ["RT", "stick X"]);
});
