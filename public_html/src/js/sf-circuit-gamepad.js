function clamp(value, min, max) {
  return Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : 0;
}

export function createCircuitGamepad(getGamepads) {
  let activeIndex = null;
  let waitForNeutral = false;
  const clear = () => {
    waitForNeutral = true;
  };
  const disconnect = (index) => {
    if (activeIndex === index) {
      activeIndex = null;
      clear();
    }
  };
  return {
    clear,
    disconnect,
    poll(enabled) {
      if (!enabled) {
        clear();
        return null;
      }
      let pad;
      try {
        pad = Array.from(getGamepads() || []).find(
          (candidate) =>
            candidate?.connected &&
            candidate.mapping === "standard" &&
            candidate.buttons?.length >= 8 &&
            candidate.axes?.length > 0 &&
            (activeIndex === null || candidate.index === activeIndex),
        );
      } catch {
        // The Gamepad API can be disabled by browser permissions policy.
      }
      if (!pad) {
        if (activeIndex !== null) disconnect(activeIndex);
        return null;
      }
      activeIndex = pad.index;
      const brake = clamp(pad.buttons[6]?.value, 0, 1);
      const throttle = clamp(pad.buttons[7]?.value, 0, 1);
      const steer = clamp(-pad.axes[0], -1, 1);
      if (waitForNeutral) {
        // Allow a slightly off-centre stick to rearm after focus is restored.
        if (brake === 0 && throttle === 0 && Math.abs(steer) <= 0.05)
          waitForNeutral = false;
        return null;
      }
      return brake || throttle || steer ? { brake, throttle, steer } : null;
    },
  };
}

export function arbitrateCircuitInput(input, controller) {
  if (!controller) return input;
  const brake = input.brake ? 1 : controller.brake;
  return {
    brake,
    throttle: brake ? 0 : input.throttle || controller.throttle,
    steer: input.steer || controller.steer,
  };
}
