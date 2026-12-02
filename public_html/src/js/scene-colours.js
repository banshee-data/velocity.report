import { surveySpeedTier } from "./survey-model.js";

const SPEED_RED = 0xf25f5c;

// Shared colour roles for the game, the homepage illustration and the surveys.
// The site stylesheet exposes these same values to the DOM.
export const SCENE_COLOURS = Object.freeze({
  canvas: 0x07090c,
  panel: 0x0d1218,
  panelBorder: 0x34434e,
  text: 0xe6ebf2,
  textSoft: 0xa7b2c0,
  vehicle: 0xf2504b,
  vehicleShade: 0x7f2a33,
  cycle: 0x6aa9ff,
  surveyCarSlow: 0x38bdf8,
  surveyCarFast: 0xdc7840,
  surveyCycle: 0xbc98f2,
  surveyBird: 0x9d9ba3,
  surveyCarHigh: SPEED_RED,
  surveyCarExtreme: 0xffffff,
  speedP98: SPEED_RED,
  walking: 0x10b981,
  primary: 0x10b981,
  primaryInk: 0x07090c,
  primaryText: 0x6ee7b7,
  bird: 0xb08bd4,
  dynamic: 0x8899a6,
  noise: 0x55606b,
  asphalt: 0x202d3b,
  path: 0x364552,
  kerb: 0x91a5b0,
  buildingWall: 0x7b858c,
  buildingRoof: 0x9a8f7c,
  buildingOutline: 0xb1aea3,
  buildingInferred: 0xa48469,
  treeCrown: 0x245238,
  treeTrunk: 0x6b503b,
});

export const SCENE_CSS_COLOURS = Object.freeze(
  Object.fromEntries(
    Object.entries(SCENE_COLOURS).map(([name, colour]) => [
      name,
      `#${colour.toString(16).padStart(6, "0")}`,
    ]),
  ),
);

export function roadUserKind(className) {
  switch (className) {
    case "car":
    case "bus":
    case "truck":
      return "vehicle";
    case "pedestrian":
      return "walking";
    case "cyclist":
    case "motorcyclist":
      return "cycle";
    default:
      return null;
  }
}

export function sceneTrackColour(className) {
  const kind = roadUserKind(className);
  if (kind) return SCENE_COLOURS[kind];
  if (className === "bird" || className === "noise")
    return SCENE_COLOURS[className];
  return SCENE_COLOURS.dynamic;
}

const SURVEY_COLOUR_ROLES = {
  under: "surveyCarSlow",
  over: "surveyCarFast",
  high: "surveyCarHigh",
  extreme: "surveyCarExtreme",
};
export function surveyPinColour(tone) {
  return SURVEY_CAR_COLOURS[tone] ?? 0x7c8898;
}

export const SURVEY_CAR_COLOURS = Object.freeze(
  Object.fromEntries(
    Object.entries(SURVEY_COLOUR_ROLES).map(([tier, role]) => [
      tier,
      SCENE_COLOURS[role],
    ]),
  ),
);
export const SURVEY_CAR_CSS_COLOURS = Object.freeze(
  Object.fromEntries(
    Object.entries(SURVEY_COLOUR_ROLES).map(([tier, role]) => [
      tier,
      SCENE_CSS_COLOURS[role],
    ]),
  ),
);

export function surveyTrackColour(className, speed, mphPerUnit = 1) {
  const kind = roadUserKind(className);
  if (kind === "vehicle")
    return (
      SURVEY_CAR_COLOURS[surveySpeedTier(speed, mphPerUnit)] ??
      SCENE_COLOURS.dynamic
    );
  if (kind === "cycle") return SCENE_COLOURS.surveyCycle;
  if (className === "bird") return SCENE_COLOURS.surveyBird;
  return sceneTrackColour(className);
}
