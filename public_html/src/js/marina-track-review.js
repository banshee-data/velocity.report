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
};
const HOMEPAGE_REVIEW = {
  stride: 1,
  digest: "e89dfd2ba0f8c3135cd122c5124cee35c8d04698707e9fa902590cf63f1573ef",
  merges: MERGES.map((merge) =>
    merge.fragment === "3f" ? { ...merge, fragment: "3g" } : merge,
  ),
  removed: ["t", "1j"],
};

function reviewFor(header, { stride, digest, merges, removed }) {
  if (
    header?.site !== SITE ||
    header.start_ns !== START_NS ||
    header.source_vrlog_sha256 !== digest ||
    header.frame_stride !== stride
  )
    return undefined;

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

export function marinaTrackReview(header) {
  return reviewFor(header, PUBLISHED_REVIEW);
}

export function marinaHomepageTrackReview(header) {
  return reviewFor(header, HOMEPAGE_REVIEW);
}
