const path = require("node:path");
const fs = require("node:fs");
const { sites } = require("./scenes.json");
const { timelineFrames } = require("./surveys.js");
const replayPath = "replay-source/stride-1";
const openingCarIds = ["v", "1b", "2r", "3a"];

function replayTrack(track) {
  const { id, classification, start, end, samples, trackMaximum } = track;
  return {
    id,
    classification,
    start,
    end,
    trackMaximum,
    samples: samples.map(
      ({
        time,
        speed,
        usable,
        coasted,
        gap,
        chartSpeed,
        chartUsable,
        chartGap,
        inMinimumBox,
      }) => ({
        time,
        speed,
        usable,
        ...(coasted ? { coasted } : {}),
        gap,
        chartSpeed,
        chartUsable,
        chartGap,
        inMinimumBox,
      }),
    ),
  };
}

module.exports = async () => {
  const { analyseStopFrames, captureCadence, trackSpeedMilestones } =
    await import("../js/survey-stop-metrics.js");
  const {
    marinaHomepageTrackReview,
    marinaSurveyEncounterId,
    marinaTrackReview,
  } = await import("../js/marina-track-review.js");
  const { formatSurveyTrackId } = await import("../js/survey-model.js");
  const { marinaCrossingEncounter } =
    await import("../js/marina-crossing-encounter.js");
  const { marinaStraightBoxYaw } = await import("../js/marina-travel-lanes.js");
  const site = sites.find(({ id }) => id === "marina-broderick");
  if (!site)
    throw new Error(
      "The homepage requires the Marina–Broderick survey in scenes.json.",
    );
  const dir = path.join(__dirname, "../scenes", site.id, replayPath);
  const part = path.join(dir, "part-000");
  const readPart = (name) =>
    JSON.parse(fs.readFileSync(path.join(part, name), "utf8"));
  const header = readPart("header.json");
  const reviewFrame = marinaHomepageTrackReview(header);
  if (!reviewFrame)
    throw new Error(
      "The Marina–Broderick homepage needs a reviewed stride-1 export.",
    );
  const frames = timelineFrames(part, readPart("index.json").chunks);
  const encounterFrames = [];
  function* reviewedFrames() {
    for (const frame of frames) {
      const reviewed = reviewFrame(frame);
      if (reviewed.tr?.some(({ id }) => id === "2r"))
        encounterFrames.push(reviewed);
      yield reviewed;
    }
  }
  const tracks = analyseStopFrames(reviewedFrames(), captureCadence(header), {
    joinFragments: false,
  });
  const granny = tracks.find(
    ({ id, classification }) => id === "13" && classification === "pedestrian",
  );
  if (!granny)
    throw new Error(
      "The Marina–Broderick replay is missing Grandma’s pedestrian track (13).",
    );
  const publishedPart = path.join(dir, "../../assets/part-000");
  const publishedHeader = JSON.parse(
    fs.readFileSync(path.join(publishedPart, "header.json"), "utf8"),
  );
  const publishedReview = marinaTrackReview(publishedHeader);
  function* reviewedPublishedFrames() {
    const { chunks } = JSON.parse(
      fs.readFileSync(path.join(publishedPart, "index.json"), "utf8"),
    );
    for (const frame of timelineFrames(publishedPart, chunks)) {
      yield publishedReview(frame);
    }
  }
  // The two exports allocate compact IDs independently, even at the same
  // capture time. Derive the survey's display yaw from its own observations.
  const publishedBoxYaws = publishedReview
    ? analyseStopFrames(
        reviewedPublishedFrames(),
        captureCadence(publishedHeader),
        { joinFragments: false },
      ).flatMap((track) => {
        const yaw = marinaStraightBoxYaw(track);
        return Number.isFinite(yaw) ? [[track.id, yaw]] : [];
      })
    : [];
  // The curated cars and reviewed encounter belong to this recording.
  const encounterCar = tracks.find(({ id }) => id === "2r");
  const encounter =
    encounterCar &&
    marinaCrossingEncounter(encounterFrames, encounterCar, granny);
  const openingTracks = openingCarIds.map((id) => {
    const car = tracks.find(
      (track) => track.id === id && track.classification === "car",
    );
    if (!car)
      throw new Error(
        `The Marina–Broderick replay is missing opening car ${formatSurveyTrackId(id)}.`,
      );
    return {
      ...replayTrack(car),
      displayId: formatSurveyTrackId(id),
      minimum: car.minimum,
      trackMinimum: car.trackMinimum,
    };
  });
  const publishedEncounterId = marinaSurveyEncounterId(publishedHeader);
  return {
    siteId: site.id,
    surveyPage: site.page,
    assets: `${site.page}assets`,
    replayAssets: `${site.page}${replayPath}`,
    northAzimuthDeg: site.north_azimuth_deg,
    vantages: [
      {
        azimuth_deg: 183.22201416831365,
        polar_deg: 71.78665471547308,
        zoom: 0.17398489422203117,
        offset_x: 5.881680961407514,
        offset_y: -17.668973865011015,
        distance_m: 31.21316598751732,
      },
      {
        azimuth_deg: 90.88941436264719,
        polar_deg: 65.02140913183145,
        zoom: 0.23698385792002744,
        offset_x: 2.672044228790863,
        offset_y: -16.148413410871765,
        distance_m: 42.515280000000004,
      },
      {
        azimuth_deg: 93.34535367873582,
        polar_deg: 0,
        zoom: 0.25032619404359424,
        offset_x: 1.7956233903245118,
        offset_y: -14.099662165857236,
        distance_m: 44.90891626335674,
      },
    ],
    featuredTrack: replayTrack(granny),
    publishedBoxYaws,
    publishedReviewedEncounter:
      encounter && publishedEncounterId
        ? { id: publishedEncounterId, data: encounter }
        : null,
    openingTracks,
    reviewedEncounter: encounter
      ? { id: encounterCar.id, data: encounter }
      : null,
    speedMilestones: [...trackSpeedMilestones(tracks, true)],
    trackCards: tracks.map((track) => {
      const { id, start, end } = track;
      const minimum = id === granny.id ? null : track.trackMinimum;
      return [
        id,
        [
          start,
          end,
          minimum?.speed ?? null,
          minimum?.time ?? null,
          marinaStraightBoxYaw(track) ?? null,
        ],
      ];
    }),
  };
};
