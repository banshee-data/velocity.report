import test from "node:test";
import assert from "node:assert/strict";

import { summariseSpeed } from "../survey-model.js";
import {
  C,
  bandBarStyle,
  histogramSvg,
  percentileRowsSvg,
  percentileStripSvg,
  recordingColour,
  shareCeiling,
  sparklineSvg,
  speedScale,
  surveyHistogramSvg,
} from "../survey-charts.js";

const speed = summariseSpeed({
  bucket_size: 5,
  p50: 18.6,
  p85: 22.6,
  p98: 26.8,
  max: 34.2,
  histogram: [
    { start_mph: 15, count: 3 },
    { start_mph: 20, count: 6 },
    { start_mph: 25, count: 1 },
  ],
});

test("histograms keep the posted limit separate from the fixed band colours", () => {
  for (const limit of [null, 20, 25]) {
    const svg = histogramSvg(speed, { width: 400, height: 200, limit });
    assert.match(svg, /data-band="15"[^>]*fill="#F59E0B"/);
    assert.doesNotMatch(svg, /<text[^>]*>[0-9]+%<\/text>/);
    for (const bin of [20, 25])
      assert.match(svg, new RegExp(`data-band="${bin}"[^>]*fill="#F97316"`));
    assert.doesNotMatch(svg, /data-band="25"[^>]*fill="#EF4444"/);
    assert.match(
      svg,
      /font-weight="700" fill="var\(--site-text,[^"]+\)"[^>]*>20<\/text>/,
    );
    if (limit === null) {
      assert.doesNotMatch(svg, /LIMIT/);
    } else {
      assert.match(
        svg,
        /<line[^>]*stroke="var\(--site-text,[^"]+\)" stroke-width="1.5"/,
      );
      assert.match(svg, new RegExp(`>LIMIT: ${limit}<`));
      assert.match(
        svg,
        new RegExp(`aria-label="[^"]*posted limit ${limit} mph"`),
      );
    }
  }
});

test("mobile hero labels mark the limit and three percentiles without showing a count or 20 mph axis tick", () => {
  const svg = histogramSvg(speed, {
    width: 168,
    height: 86,
    compact: true,
    showPercentileLabels: true,
    showTrackCount: false,
    limit: 20,
  });
  for (const label of ["LIMIT: 20", "P50", "P85", "P98"])
    assert.match(svg, new RegExp(`>${label}<`));
  assert.doesNotMatch(svg, />20<|vehicle tracks|\d tracks|P95/);
  const labelX = (label) =>
    Number(svg.match(new RegExp(`<text x="([0-9.]+)"[^>]*>${label}<`))?.[1]);
  assert.ok(labelX("P98") - labelX("P85") >= 25);
});

test("a single-series histogram accepts an omitted or null overall", () => {
  const svg = histogramSvg(speed);
  assert.equal(histogramSvg(speed, { overall: null }), svg);
  assert.match(
    svg,
    /data-band="20"[^>]*><title>20–25 mph: 6 tracks \(60\.0%\)/,
  );
  assert.doesNotMatch(svg, /data-speed-series/);
});

test("approach histograms pair a darker overall bar with the selected share inside each speed bin", () => {
  const selection = summariseSpeed({
    track_count: 4,
    histogram: [{ start_mph: 20, count: 4 }],
  });
  const svg = surveyHistogramSvg(selection, "lensMini", {
    overall: speed,
    approachLabel: "Southbound Van Ness Ave",
  });
  const bar = (role) => {
    const [, x, width, height, opacity] = svg.match(
      new RegExp(
        `<rect data-band="20"[^>]*data-speed-series="${role}" x="([\\d.]+)"[^>]*width="([\\d.]+)" height="([\\d.]+)"[^>]*opacity="([\\d.]+)"`,
      ),
    );
    return { x: +x, width: +width, height: +height, opacity: +opacity };
  };
  const overall = bar("overall");
  const approach = bar("approach");
  assert.ok(overall.x + overall.width < approach.x);
  assert.ok(Math.abs(overall.width - approach.width) <= 0.1);
  assert.ok(Math.abs(overall.height / approach.height - 0.6) < 0.01);
  assert.ok(overall.opacity < approach.opacity);
  assert.match(
    svg,
    /Southbound Van Ness Ave 100\.0% \(4 tracks\), overall 60\.0% \(6 tracks\)/,
  );
  assert.match(
    svg,
    /Southbound Van Ness Ave 0\.0% \(0 tracks\), overall 30\.0% \(3 tracks\)/,
  );
  assert.doesNotMatch(svg, /data-band="15"[^>]*data-speed-series="approach"/);

  const bin = speed.bins.find((entry) => entry.from === 20);
  const style = (selected, role) => bandBarStyle(bin, selected, "over", role);
  assert.equal(style(null, "overall").opacity, overall.opacity);
  assert.equal(style(null, "approach").opacity, approach.opacity);
  for (const selected of [20, 25]) {
    const baseline = style(selected, "overall");
    const selectedApproach = style(selected, "approach");
    assert.equal(baseline.opacity / selectedApproach.opacity, 0.48);
    assert.equal(baseline.stroke, selectedApproach.stroke);
  }
});

test("the shared scale and ceiling cover every recording", () => {
  assert.deepEqual(speedScale([speed], null), { lo: 5, hi: 40 });
  assert.deepEqual(speedScale([speed], 40), { lo: 5, hi: 45 });
  assert.equal(shareCeiling([speed]), 60);
  assert.equal(shareCeiling([]), 5);
});

test("the percentile strip labels every 5 mph and distinguishes 20 from the posted limit", () => {
  for (const width of [311, 360]) {
    const svg = percentileStripSvg(speed, { width, limit: 25 });
    const ticks = [...svg.matchAll(/<text([^>]*)>(\d+)<\/text>/g)];
    assert.deepEqual(
      ticks.map(([, , mph]) => Number(mph)),
      [10, 15, 20, 25, 30, 35, 40],
    );
    for (const [, style, mph] of ticks) {
      if (mph === "20")
        assert.ok(
          style.includes(`font-size="14" font-weight="700" fill="${C.text}"`),
        );
      else assert.ok(style.includes(`font-size="9" fill="${C.soft}"`));
    }
    assert.match(svg, />LIMIT: 25</);
    assert.match(svg, />P98</);
  }
  for (const values of [
    { p50: 6, p85: 8, p98: 9, max: 10 },
    { p50: 32, p85: 38, p98: 40, max: 45 },
  ]) {
    assert.match(percentileStripSvg({ ...speed, ...values }), />20<\/text>/);
  }
});

test("percentile rows and sparklines escape labels and tolerate no limit", () => {
  const svg = percentileRowsSvg(
    [{ label: "Jan <2026>", colour: "#fff", speed }],
    { width: 300 },
  );
  assert.match(svg, /Jan &lt;2026&gt;/);
  assert.doesNotMatch(svg, /LIMIT/);
  assert.match(sparklineSvg(speed), /^<svg/);
  assert.equal(sparklineSvg(null), "");
});

test("the latest recording always takes the latest colour", () => {
  assert.equal(recordingColour(2, 3), "#6ee7b7");
  assert.equal(recordingColour(0, 1), "#6ee7b7");
  assert.notEqual(recordingColour(0, 3), "#6ee7b7");
});

test("histogram bars carry their band and fade around a selection", () => {
  const speed = summariseSpeed({
    bucket_size: 5,
    track_count: 4,
    p50: 18,
    p85: 24,
    p98: 27,
    max: 27,
    histogram: [
      { start_mph: 15, count: 2 },
      { start_mph: 20, count: 1 },
      { start_mph: 25, count: 1 },
    ],
  });
  const svg = histogramSvg(speed, { limit: 25 });
  for (const from of [15, 20, 25])
    assert.match(svg, new RegExp(`data-band="${from}"`));

  const [under, over] = speed.bins;
  assert.deepEqual(bandBarStyle(under, null), {
    opacity: 0.7,
    stroke: null,
  });
  assert.deepEqual(bandBarStyle(over, null), {
    opacity: 0.85,
    stroke: null,
  });
  assert.equal(bandBarStyle(under, 15).opacity, 0.95);
  assert.ok(bandBarStyle(under, 15).stroke);
  assert.deepEqual(bandBarStyle(over, 15), { opacity: 0.25, stroke: null });
});

test("all chart markers follow their own speed and white labels have black ink", () => {
  const sample = {
    ...speed,
    p98: 34.2,
    max: 42,
    bins: [
      ...speed.bins,
      { from: 30, to: 35, count: 1, share: 0.1 },
      { from: 40, to: 45, count: 1, share: 0.1 },
    ],
  };
  const histogram = histogramSvg(sample);
  assert.match(
    histogram,
    /data-band="30" data-speed-tier="high"[^>]*fill="#EF4444"/,
  );
  assert.match(
    histogram,
    /data-band="40" data-speed-tier="extreme"[^>]*fill="#EF4444" stroke="#FFFFFF"/,
  );
  for (const svg of [
    histogram,
    percentileStripSvg(sample),
    percentileRowsSvg([{ label: "First", colour: "#fff", speed: sample }]),
  ]) {
    assert.match(
      svg,
      /data-speed-tier="neighbourhood"[^>]*fill="#F59E0B"[^>]*>P50</,
    );
    assert.match(svg, /data-speed-tier="over"[^>]*fill="#F97316"[^>]*>P85</);
    assert.match(svg, /data-speed-tier="high"[^>]*fill="#EF4444"[^>]*>P98</);
  }
  assert.match(
    percentileStripSvg(sample),
    /data-speed-tier="extreme"[^>]*fill="#000"[^>]*>MAX</,
  );
});
