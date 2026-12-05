// Reviewer-confirmed identity for one exact Marina–Broderick export. These
// identifiers are local to the part and must not be reused after a refresh.
const REVIEWED_RECORDING = {
  site: "marina-broderick",
  startNs: "1788368604602530330",
  digest: "e8fad59d1262159ce3880b5efece6b9fe9763eecd1bbbf48820a51fae9e005d7",
  from: "10",
  to: "1s",
  // The first new box is undersized. Begin at the next recorded frame.
  handoffUs: 26_224_231,
};

export function marinaTrackReview(header) {
  const { site, startNs, digest, from, to, handoffUs } = REVIEWED_RECORDING;
  if (
    header?.site !== site ||
    header.start_ns !== startNs ||
    header.source_vrlog_sha256 !== digest ||
    header.frame_stride !== 2
  )
    return undefined;

  return (frame) => {
    if (!frame.tr?.some(({ id }) => id === from || id === to)) return frame;
    const beforeHandoff = frame.t < handoffUs;
    const discard = beforeHandoff ? to : from;
    return {
      ...frame,
      tr: frame.tr
        .filter(({ id }) => id !== discard)
        .map((track) =>
          track.id === to
            ? { ...track, id: from, replayFragmentId: to }
            : track,
        ),
    };
  };
}
