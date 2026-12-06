// Reviewed tracks for one exact Marina–Broderick export. These
// identifiers are local to the part and must not be reused after a refresh.
const REVIEWED_RECORDING = {
  site: "marina-broderick",
  startNs: "1788368604602530330",
  digest: "e8fad59d1262159ce3880b5efece6b9fe9763eecd1bbbf48820a51fae9e005d7",
};

const MERGES = [
  // The first new box is undersized. Begin at the next recorded frame.
  { id: "10", fragment: "1s", handoffUs: 26_224_231 },
  // Prefer the primary sample in the overlap. Keep any observed prefix or tail.
  { id: "3a", fragment: "3b" },
  { id: "3h", fragment: "3f" },
  { id: "1o", fragment: "1z" },
  { id: "2r", fragment: "2v" },
  { id: "33", fragment: "32" },
];
const MERGE_BY_ID = new Map(
  MERGES.flatMap((merge) => [
    [merge.id, merge],
    [merge.fragment, merge],
  ]),
);
const REMOVED = new Set(["s", "1j"]);

export function marinaTrackReview(header) {
  const { site, startNs, digest } = REVIEWED_RECORDING;
  if (
    header?.site !== site ||
    header.start_ns !== startNs ||
    header.source_vrlog_sha256 !== digest ||
    header.frame_stride !== 2
  )
    return undefined;

  return (frame) => {
    if (!frame.tr?.some(({ id }) => MERGE_BY_ID.has(id) || REMOVED.has(id)))
      return frame;
    const ids = new Set(frame.tr.map(({ id }) => id));
    return {
      ...frame,
      tr: frame.tr.flatMap((track) => {
        if (REMOVED.has(track.id)) return [];
        const merge = MERGE_BY_ID.get(track.id);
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
