const historyLimit = 8;
const motionSeconds = 12;
const movementNames = ["LT", "RT", "stick X"];

export const controllerStatuses = {
  "GP-00": [
    "Controller live",
    "Use Run input check to test both triggers and steering while the page stays focused.",
  ],
  "GP-01": [
    "Waiting for controller",
    "Confirm it says Connected in Bluetooth settings. Return to this tab, tap the page and press A on the controller.",
  ],
  "GP-02": [
    "Browser reported a disconnect",
    "Check the controller power and Bluetooth connection. Reconnect, return to this tab and press A.",
  ],
  "GP-03": [
    "Controller missing from Gamepad API",
    "Return to a focused Safari tab and press A. If it stays missing, check Bluetooth and retry in windowed Safari.",
  ],
  "GP-04": [
    "Polling paused",
    "Return to this page and keep it visible. Press A if the controller does not reappear.",
  ],
  "GP-05": [
    "Layout differs from the game's controls",
    "Inspect Raw gamepad data. Try a focused Safari tab and check whether the layout reports standard.",
  ],
  "GP-06": ["Insecure page", "Open the HTTPS version of this page."],
  "GP-07": [
    "Gamepad API unavailable",
    "Open this page directly in Safari and record the browser version in the report.",
  ],
  "GP-08": [
    "Gamepad read failed",
    "Open this page as its own Safari tab and record the browser error shown below.",
  ],
};

function samePad(a, b) {
  return a?.index === b?.index && a?.id === b?.id;
}

function metersOf(pad) {
  if (pad.mapping !== "standard" || !(pad.buttons?.length >= 8)) return null;
  const inputs = [pad.buttons[6]?.value, pad.buttons[7]?.value, pad.axes?.[0]];
  return inputs.every(Number.isFinite) ? inputs : null;
}

export function createControllerDiagnostic(readGamepads) {
  let selected = null;
  let present = false;
  let loss = null;
  let code;
  let reading = null;
  let check = null;
  let previousPresentation;
  let dropped = 0;
  let recovered = 0;
  const events = [];

  function record(at, summary) {
    events.unshift({ at, summary });
    if (events.length > historyLimit) events.pop();
  }

  function markLost(at, error) {
    if (present) dropped++;
    finishCheck(at, true);
    present = false;
    loss = { at, code: error };
  }

  function finishCheck(at, interrupted = false) {
    if (check?.state !== "running") return;
    check.missing = movementNames.filter(
      (_, index) => check.max[index] - check.min[index] < 0.15,
    );
    check.state = interrupted
      ? "interrupted"
      : check.missing.length
        ? "incomplete"
        : "passed";
    record(
      at,
      check.state === "passed"
        ? "Input check passed"
        : `GP-09 Input check ${check.state}`,
    );
  }

  return {
    event(type, pad, at) {
      record(
        at,
        `${type === "connect" ? "Connect" : "Disconnect"} event · slot ${pad.index} · ${pad.id}`,
      );
      if (type === "disconnect" && samePad(pad, selected))
        markLost(at, "GP-02");
    },
    startCheck(at) {
      if (!reading || code !== "GP-00") return;
      check = {
        state: "running",
        controller: selected,
        until: at + motionSeconds * 1000,
        min: [...reading],
        max: [...reading],
        fractional: [false, false],
      };
      record(at, "Input check started");
    },
    sample(environment) {
      const { at, secure, supported, visible, focused, presentation } =
        environment;
      let next = "GP-00";
      let pad = null;
      let current;
      let reported = null;
      let detail = "";
      reading = null;

      if (previousPresentation && previousPresentation !== presentation)
        record(at, `Display changed to ${presentation}`);
      previousPresentation = presentation;
      if (!secure) next = "GP-06";
      else if (!supported) next = "GP-07";
      else if (!visible || !focused) {
        next = "GP-04";
        detail = visible ? "Tab visible, focus lost" : "Tab hidden";
      } else {
        try {
          const pads = Array.from(readGamepads() || []).filter(
            (item) => item?.connected,
          );
          reported = pads.length;
          current = pads.find((item) => samePad(item, selected));
          pad =
            current && metersOf(current)
              ? current
              : pads.find((item) => metersOf(item)) ||
                current ||
                pads[0] ||
                null;
        } catch (error) {
          next = "GP-08";
          detail = String(error?.name || "Unknown error");
        }
        if (next === "GP-00") {
          if (!pad) {
            if (present) markLost(at, "GP-03");
            next = loss?.code || "GP-01";
          } else {
            const changed = selected && !samePad(pad, selected);
            if (changed && present && !current) markLost(at, "GP-03");
            if (selected && !present) recovered++;
            if (changed || !present) {
              const label = !selected
                ? "First controller seen"
                : changed
                  ? "Selected a different controller"
                  : "Controller visible again";
              record(at, `${label} · slot ${pad.index}`);
            }
            present = true;
            selected = {
              id: pad.id,
              index: pad.index,
              mapping: pad.mapping,
              buttons: pad.buttons?.length ?? 0,
              axes: pad.axes?.length ?? 0,
            };
            reading = metersOf(pad);
            if (!reading) next = "GP-05";
          }
        }
      }

      if (next !== code) {
        code = next;
        record(
          at,
          `${code} ${controllerStatuses[code][0]}${detail ? " · " + detail : ""}`,
        );
      }
      if (check?.state === "running") {
        if (!reading || !samePad(check.controller, selected))
          finishCheck(at, true);
        else {
          for (const [i, value] of reading.entries()) {
            check.min[i] = Math.min(check.min[i], value);
            check.max[i] = Math.max(check.max[i], value);
            if (i < 2 && value > 0.05 && value < 0.95)
              check.fractional[i] = true;
          }
          if (at >= check.until) finishCheck(at);
        }
      }

      return {
        code,
        detail,
        device: selected,
        reported,
        dropped,
        recovered,
        loss,
        reading,
        face: reading
          ? [Boolean(pad.buttons[2]?.pressed), Boolean(pad.buttons[3]?.pressed)]
          : null,
        raw: pad,
        check,
        secondsLeft:
          check?.state === "running"
            ? Math.max(0, Math.ceil((check.until - at) / 1000))
            : 0,
        events,
      };
    },
  };
}
