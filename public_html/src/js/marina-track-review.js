// Reviews apply to exact Marina–Broderick exports. Track IDs are part-local.
const SITE = "marina-broderick";
const START_NS = "1788368604602530330";

const MERGES = [
  // Skip undersized boxes before the reviewed handoff.
  { id: "10", fragment: "1s", handoffUs: 26_224_231 },
  // Prefer the primary sample in the overlap. Keep any observed prefix or tail.
  { id: "3a", fragment: "3b" },
  { id: "3h", fragment: "3f" },
  { id: "1o", fragment: "1z" },
  { id: "2r", fragment: "2v" },
  { id: "33", fragment: "32" },
];
const PUBLISHED_REVIEW = {
  stride: 2,
  digest: "e8fad59d1262159ce3880b5efece6b9fe9763eecd1bbbf48820a51fae9e005d7",
  merges: MERGES,
  removed: ["s", "1j"],
  encounterId: "2r",
};
// These three compact IDs changed when the same observed rows were re-exported.
const BUMPER_REVIEW = {
  stride: 2,
  digest: "a08bb7eb8443cf685185f2014bcfeaf49cb5ae25865446df9859222e03fa21e4",
  merges: MERGES.map((merge) => ({
    ...merge,
    id: merge.id === "2r" ? "2s" : merge.id,
    fragment: merge.fragment === "3f" ? "3g" : merge.fragment,
  })),
  removed: ["t", "1j"],
  encounterId: "2s",
};
const HOMEPAGE_REVIEW = {
  stride: 1,
  digest: "e89dfd2ba0f8c3135cd122c5124cee35c8d04698707e9fa902590cf63f1573ef",
  merges: MERGES.map((merge) =>
    merge.fragment === "3f" ? { ...merge, fragment: "3g" } : merge,
  ),
  removed: ["t", "1j"],
};

const HOMEPAGE_BUMPER_REVIEW = {
  ...HOMEPAGE_REVIEW,
  digest: BUMPER_REVIEW.digest,
};

function matchesReview(header, { stride, digest }) {
  return (
    header?.site === SITE &&
    header.start_ns === START_NS &&
    header.source_vrlog_sha256 === digest &&
    header.frame_stride === stride
  );
}

function reviewFor(header, review) {
  if (!review || !matchesReview(header, review)) return undefined;
  const { merges, removed } = review;
  const mergeById = new Map(
    merges.flatMap((merge) => [
      [merge.id, merge],
      [merge.fragment, merge],
    ]),
  );
  const removedIds = new Set(removed);
  return (frame) => {
    if (!frame.tr?.some(({ id }) => mergeById.has(id) || removedIds.has(id)))
      return frame;
    const ids = new Set(frame.tr.map(({ id }) => id));
    return {
      ...frame,
      tr: frame.tr.flatMap((track) => {
        if (removedIds.has(track.id)) return [];
        const merge = mergeById.get(track.id);
        if (!merge) return [track];
        const usePrimary =
          merge.handoffUs == null
            ? ids.has(merge.id)
            : frame.t < merge.handoffUs;
        if (usePrimary) return track.id === merge.id ? [track] : [];
        if (track.id !== merge.fragment) return [];
        // Break the trail and chart at the observed change of source box.
        return [{ ...track, id: merge.id, replayFragmentId: merge.fragment }];
      }),
    };
  };
}

function publishedReview(header) {
  return [BUMPER_REVIEW, PUBLISHED_REVIEW].find((review) =>
    matchesReview(header, review),
  );
}

export function marinaTrackReview(header) {
  return reviewFor(header, publishedReview(header));
}

export function marinaSurveyEncounterId(header) {
  return publishedReview(header)?.encounterId;
}

export function marinaHomepageTrackReview(header) {
  return (
    reviewFor(header, HOMEPAGE_BUMPER_REVIEW) ??
    reviewFor(header, HOMEPAGE_REVIEW)
  );
}
