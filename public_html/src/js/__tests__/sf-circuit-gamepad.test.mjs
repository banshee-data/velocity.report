import assert from "node:assert/strict";
import test from "node:test";
import {
  arbitrateCircuitInput,
  createCircuitGamepad,
} from "../sf-circuit-gamepad.js";
import { drivingInput } from "../sf-touch-controls.js";

const neutral = { throttle: 0, brake: false, steer: 0 };
function gamepad({
  index = 0,
  mapping = "standard",
  brake = 0,
  throttle = 0,
  axis = 0,
} = {}) {
  const buttons = Array.from({ length: 8 }, () => ({ value: 0 }));
  buttons[6].value = brake;
  buttons[7].value = throttle;
  return { index, mapping, connected: true, buttons, axes: [axis] };
}

test("sample both triggers and left-positive steering before brake-first arbitration", () => {
  let polls = 0;
  const pad = createCircuitGamepad(() => {
    polls++;
    return [gamepad({ brake: 0.76, throttle: 0.24, axis: -0.46 })];
  });
  const sample = pad.poll(true);
  assert.deepEqual(sample, { brake: 0.76, throttle: 0.24, steer: 0.46 });
  for (let tick = 0; tick < 3; tick++)
    assert.deepEqual(arbitrateCircuitInput(neutral, sample), {
      brake: 0.76,
      throttle: 0,
      steer: 0.46,
    });
  assert.equal(polls, 1);
});

test("keyboard and touch remain available with a standard controller", () => {
  const pad = createCircuitGamepad(() => [
    gamepad({ mapping: "", throttle: 1 }),
    gamepad({ index: 1, throttle: 0.24, axis: 1 }),
  ]);
  const sample = pad.poll(true);
  assert.deepEqual(arbitrateCircuitInput(neutral, sample), {
    brake: 0,
    throttle: 0.24,
    steer: -1,
  });
  const keyboard = drivingInput(new Set(["brake", "left"]), neutral);
  assert.deepEqual(arbitrateCircuitInput(keyboard, sample), {
    brake: 1,
    throttle: 0,
    steer: 1,
  });
  const touch = drivingInput(new Set(), { ...neutral, throttle: -1, steer: 1 });
  assert.deepEqual(arbitrateCircuitInput(touch, sample), {
    brake: 0,
    throttle: -1,
    steer: 1,
  });
  assert.equal(arbitrateCircuitInput(touch, null), touch);
});

test("a blur or disconnect drops held demand until the controls return to neutral", () => {
  const held = gamepad({ throttle: 1 });
  let pads = [held];
  const pad = createCircuitGamepad(() => pads);
  assert.equal(pad.poll(true).throttle, 1);
  pad.clear();
  assert.equal(pad.poll(false), null);
  assert.equal(pad.poll(true), null);
  pads = [gamepad({ axis: 0.02 })];
  assert.equal(pad.poll(true), null);
  pads = [held];
  assert.equal(pad.poll(true).throttle, 1);
  pad.disconnect(held.index);
  assert.equal(pad.poll(true), null);
  pads = [];
  assert.equal(pad.poll(true), null);
  pads = [gamepad()];
  assert.equal(pad.poll(true), null);
  pads = [held];
  assert.equal(pad.poll(true).throttle, 1);
  pads = [null];
  assert.equal(pad.poll(true), null);
  pads = [held];
  assert.equal(pad.poll(true), null);
});

test("blocked or missing Gamepad API leaves only keyboard and touch input", () => {
  assert.equal(createCircuitGamepad(() => undefined).poll(true), null);
  assert.equal(
    createCircuitGamepad(() => {
      throw new Error("blocked");
    }).poll(true),
    null,
  );
});

test("top face button restarts once per press and requires release after a blur", () => {
  const controller = gamepad({ throttle: 1 });
  const pad = createCircuitGamepad(() => [controller]);
  controller.buttons[2].pressed = true;
  assert.equal(pad.poll(true).restart, undefined);
  controller.buttons[3].pressed = true;
  assert.equal(pad.poll(true).restart, true);
  pad.clear();
  assert.equal(pad.poll(true), null);
  controller.buttons[3].pressed = false;
  assert.equal(pad.poll(true), null);
  controller.buttons[3].pressed = true;
  assert.deepEqual(pad.poll(true), {
    brake: 0,
    throttle: 0,
    steer: 0,
    restart: true,
  });
  pad.suspend();
  assert.equal(pad.poll(true), null);
  controller.buttons[3].pressed = false;
  pad.poll(true);
  controller.buttons[3].pressed = true;
  assert.equal(pad.poll(true).restart, true);
});

test("left face button cycles the camera once per press independently of restart", () => {
  const controller = gamepad({ throttle: 0.4 });
  const pad = createCircuitGamepad(() => [controller]);
  controller.buttons[2].pressed = true;
  const sample = pad.poll(true);
  assert.equal(sample.changeView, true);
  assert.equal(sample.restart, undefined);
  assert.equal(sample.throttle, 0.4);
  assert.equal(pad.poll(true).changeView, undefined);
  pad.suspend();
  assert.equal(pad.poll(true), null);
  controller.buttons[2].pressed = false;
  pad.poll(true);
  controller.buttons[2].pressed = true;
  assert.equal(pad.poll(true).changeView, true);
});
