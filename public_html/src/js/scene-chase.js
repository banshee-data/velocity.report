import * as THREE from "../vendor/three/three.module.js";
import { horizonBasis } from "./scene-horizon.js";
import { trackBoxAnchor } from "./scene-track-box.js";
import {
  CHASE_IDLE_SECONDS,
  MAX_CHASE_STOP_US,
  createChaseLookahead,
  hasChasePosition,
  isChaseVehicle,
  selectChaseRun,
} from "./scene-chase-selection.js";

export const CHASE_HISTORY_SECONDS = 6;

const STANDOFF_M = 14;
const EYE_HEIGHT_M = 5;
const FOLLOW_SLACK_M = 2.5;
const MAX_PATH_GAP_US = 500000;
const MAX_PATH_SPEED_MPS = 40;
const HANDOFF_SECONDS = 0.85;

// Exact critically damped step for a goal held over this animation interval.
function damp(channel, goal, response, dt) {
  const error = channel.value - goal;
  const swing = (channel.velocity + response * error) * dt;
  const decay = Math.exp(-response * dt);
  channel.value = goal + (error + swing) * decay;
  channel.velocity = (channel.velocity - response * swing) * decay;
}

function difference(a, b) {
  return Math.atan2(Math.sin(a - b), Math.cos(a - b));
}

export function createChaseRig(upSensor, grounding) {
  const basis = horizonBasis(upSensor);
  const lookahead = createChaseLookahead();
  const east = new THREE.Vector3(...basis.east);
  const up = new THREE.Vector3(...basis.up);
  const south = new THREE.Vector3(...basis.south);
  const eye = new THREE.Vector3();
  const target = new THREE.Vector3();
  const view = { eye, target };
  const focus = new THREE.Vector3();
  const displayedFocus = new THREE.Vector3();
  const goal = new THREE.Vector3();
  const followGoal = new THREE.Vector3();
  const velocity = new THREE.Vector3();
  const error = new THREE.Vector3();
  const swing = new THREE.Vector3();
  const rear = new THREE.Vector3();
  const yaw = { value: 0, velocity: 0 };
  const height = { value: EYE_HEIGHT_M, velocity: 0 };
  let goalYaw = 0;
  let goalHeight = EYE_HEIGHT_M;
  let displayedYaw = 0;
  let displayedHeight = EYE_HEIGHT_M;
  let tracking = false;
  let visible = false;
  let id = null;
  let focusedIds = null;
  let part = null;
  let frameTime = -Infinity;
  let trackTime = -Infinity;
  let lastMoving = -Infinity;
  let stagedStart = null;
  let acquisitionStart = null;
  let handoff = null;

  function baseOf(track) {
    const base = grounding?.pose(track).base ?? [track.x, track.z, -track.y];
    return new THREE.Vector3(...base);
  }

  function pathBehind(track, frames, time, mask) {
    const points = [goal.clone()];
    let previousTime = time;
    let previousTrack = track;
    for (let i = frames.length - 1; i >= 0; i--) {
      const frame = frames[i];
      if (frame.t >= previousTime) continue;
      const gap = previousTime - frame.t;
      if (gap > MAX_PATH_GAP_US || time - frame.t > CHASE_HISTORY_SECONDS * 1e6)
        break;
      const sample = frame.tr?.find((t) => t.id === track.id);
      if (
        !sample ||
        sample.replayFragmentId !== previousTrack.replayFragmentId ||
        !hasChasePosition(sample) ||
        mask?.hides(sample) ||
        mask?.crosses(trackBoxAnchor(sample), trackBoxAnchor(previousTrack))
      )
        break;
      const base = baseOf(sample);
      if (
        base.distanceTo(points.at(-1)) >
        1.25 + (gap / 1e6) * MAX_PATH_SPEED_MPS
      )
        break;
      points.push(base);
      previousTime = frame.t;
      previousTrack = sample;
    }

    // A short symmetric filter rounds bends and removes sample jitter while
    // keeping the current grounded box position as the path endpoint.
    const smooth = points.map((point, i) =>
      i > 0 && i + 1 < points.length
        ? point
            .clone()
            .multiplyScalar(0.5)
            .addScaledVector(points[i - 1], 0.25)
            .addScaledVector(points[i + 1], 0.25)
        : point,
    );
    let farthest = smooth[0];
    let distance = 0;
    let previous = smooth[0];
    let previousSpan = 0;
    for (const point of smooth.slice(1)) {
      const span = error.copy(point).sub(goal).projectOnPlane(up).length();
      if (span >= STANDOFF_M)
        return previous
          .clone()
          .lerp(point, (STANDOFF_M - previousSpan) / (span - previousSpan));
      if (span > distance) {
        farthest = point;
        distance = span;
      }
      previous = point;
      previousSpan = span;
    }
    return distance >= 0.75 ? farthest : null;
  }

  function drawPose() {
    displayedFocus.copy(focus);
    displayedYaw = yaw.value;
    displayedHeight = height.value;
    if (handoff) {
      const t = Math.min(1, handoff.elapsed / HANDOFF_SECONDS);
      const blend = t ** 3 * (10 + t * (-15 + 6 * t));
      displayedFocus.lerp(handoff.focus, 1 - blend);
      displayedYaw = handoff.yaw + difference(yaw.value, handoff.yaw) * blend;
      displayedHeight = THREE.MathUtils.lerp(
        handoff.height,
        height.value,
        blend,
      );
      if (t === 1) handoff = null;
    }
    rear
      .copy(east)
      .multiplyScalar(Math.cos(displayedYaw))
      .addScaledVector(south, Math.sin(displayedYaw));
    eye
      .copy(displayedFocus)
      .addScaledVector(rear, STANDOFF_M)
      .addScaledVector(up, displayedHeight);
    target
      .copy(displayedFocus)
      .addScaledVector(up, 1.4)
      .addScaledVector(rear, -2);
    visible = true;
  }

  function reset(forgetView = false) {
    tracking = false;
    id = null;
    part = null;
    frameTime = -Infinity;
    trackTime = -Infinity;
    lastMoving = -Infinity;
    stagedStart = null;
    acquisitionStart = null;
    lookahead.reset();
    handoff = null;
    if (forgetView) visible = false;
  }

  function automaticSubject(frame, mask, { rate, playing, readAhead }) {
    const runs = lookahead.runs(frame.t, rate, readAhead, mask);
    if (frame.t === frameTime && (tracking || !runs)) return;
    const available = new Map(
      (frame.tr ?? [])
        .filter((track) => isChaseVehicle(track, mask))
        .map((track) => [track.id, track]),
    );
    const previous = available.get(id);
    if (playing && stagedStart !== null && frame.t < stagedStart) return;
    stagedStart = null;
    if (previous?.spd > 1) lastMoving = frame.t;
    const continuing = runs?.some(
      (run) => run.track.id === id && run.start <= frame.t && run.end > frame.t,
    );
    let next = previous;
    if (runs && !continuing && frame.t - lastMoving > MAX_CHASE_STOP_US)
      next = null;
    const idleUs = CHASE_IDLE_SECONDS * rate * 1e6;
    acquisitionStart ??= frame.t;
    if (
      !tracking &&
      readAhead &&
      playing &&
      !runs &&
      frame.t - acquisitionStart < idleUs
    )
      return;
    if (!next && tracking && frame.t - trackTime < idleUs) return;
    if (!next && runs) {
      const planned = selectChaseRun(runs, available, frame.t, rate, playing);
      if (planned) {
        next = planned.track;
        if (planned.start > frame.t) stagedStart = planned.start;
      }
    }
    // An unavailable lookahead must not leave Chase stranded. Use the
    // closest moving subject until the recorded run lengths are known.
    if (!next) {
      let closest = Infinity;
      for (const candidate of available.values()) {
        if (!(candidate.spd > 1)) continue;
        const distance = tracking
          ? baseOf(candidate).distanceToSquared(goal)
          : 0;
        if (distance >= closest) continue;
        closest = distance;
        next = candidate;
      }
    }
    return next;
  }

  return {
    get view() {
      return visible ? view : null;
    },
    get subjectId() {
      return stagedStart === null ? id : null;
    },
    reset,
    observe(
      frame,
      partIndex,
      history = [],
      mask,
      { rate = 1, playing = true, readAhead, subjectIds = null } = {},
    ) {
      if (!Number.isFinite(frame.t)) return;
      if (
        part !== partIndex ||
        frame.t < frameTime ||
        focusedIds !== subjectIds
      )
        reset();
      focusedIds = subjectIds;
      part = partIndex;
      const next = subjectIds
        ? frame.t !== frameTime &&
          frame.tr?.find(
            (track) => subjectIds.has(track.id) && hasChasePosition(track),
          )
        : automaticSubject(frame, mask, { rate, playing, readAhead });
      frameTime = frame.t;
      if (!next) return;
      const changed = next.id !== id || stagedStart !== null;
      if (next.spd > 1) lastMoving = frame.t;
      const base = baseOf(next);
      const gap = frame.t - trackTime;
      const displacement = tracking ? goal.distanceTo(base) : 0;
      const relocated =
        tracking &&
        (displacement > 1.25 + (gap / 1e6) * MAX_PATH_SPEED_MPS ||
          (gap > MAX_PATH_GAP_US && displacement > FOLLOW_SLACK_M));
      trackTime = frame.t;
      goal.copy(base);
      followGoal.copy(base);
      const behind =
        stagedStart === null ? pathBehind(next, history, frame.t, mask) : null;
      if (behind) {
        rear.copy(behind).sub(goal).projectOnPlane(up).normalize();
        goalYaw = Math.atan2(rear.dot(south), rear.dot(east));
      } else if (changed || relocated || !tracking) {
        // Box yaw describes an axis and can face opposite to travel.
        const heading = next.hdg ?? next.bh ?? 0;
        rear
          .set(Math.cos(heading), 0, -Math.sin(heading))
          .projectOnPlane(up)
          .negate();
        goalYaw = Math.atan2(rear.dot(south), rear.dot(east));
      }
      rear
        .copy(east)
        .multiplyScalar(Math.cos(goalYaw))
        .addScaledVector(south, Math.sin(goalYaw));
      const groundPoint = rear.multiplyScalar(STANDOFF_M).add(goal);
      if (behind)
        groundPoint.addScaledVector(up, error.copy(behind).sub(goal).dot(up));
      const ground = grounding?.onGround(groundPoint.toArray());
      if (ground) groundPoint.fromArray(ground);
      goalHeight = Math.max(3.4, EYE_HEIGHT_M + groundPoint.sub(goal).dot(up));

      if (changed || relocated || !tracking) {
        if (tracking)
          handoff = {
            focus: displayedFocus.clone(),
            yaw: displayedYaw,
            height: displayedHeight,
            elapsed: 0,
          };
        id = next.id;
        focus.copy(goal);
        velocity.set(0, 0, 0);
        yaw.value = goalYaw;
        yaw.velocity = 0;
        height.value = goalHeight;
        height.velocity = 0;
        tracking = true;
        drawPose();
      }
    },
    interpolatePosition(frame, positions) {
      // Keep subject selection, continuity checks and path history on the
      // recorded samples. Only the presentation target moves between them.
      followGoal.copy(goal);
      const position = positions?.get(this.subjectId);
      if (!position) return;
      const sample = frame.tr?.find((track) => track.id === id);
      if (sample) followGoal.copy(baseOf({ ...sample, ...position }));
    },
    advance(seconds) {
      if (!tracking || !(seconds > 0)) return false;
      if (
        !handoff &&
        focus.distanceToSquared(followGoal) < 1e-8 &&
        Math.abs(difference(goalYaw, yaw.value)) < 1e-4 &&
        Math.abs(goalHeight - height.value) < 1e-4 &&
        velocity.lengthSq() < 1e-8 &&
        Math.abs(yaw.velocity) < 1e-4 &&
        Math.abs(height.velocity) < 1e-4
      )
        return false;
      const dt = Math.min(seconds, 0.08);
      const response = 18;
      const decay = Math.exp(-response * dt);
      error.copy(focus).sub(followGoal);
      swing.copy(velocity).addScaledVector(error, response).multiplyScalar(dt);
      velocity.addScaledVector(swing, -response).multiplyScalar(decay);
      focus
        .copy(followGoal)
        .add(
          error.add(swing).multiplyScalar(decay).clampLength(0, FOLLOW_SLACK_M),
        );
      damp(yaw, yaw.value + difference(goalYaw, yaw.value), 10, dt);
      damp(height, goalHeight, 12, dt);
      if (handoff) handoff.elapsed += dt;
      drawPose();
      return true;
    },
  };
}
