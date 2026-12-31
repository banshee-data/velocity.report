import assert from "node:assert/strict";
import { test } from "node:test";
import { createCrosswalkPaint } from "../scene-vectors.js";
import {
  mountCrosswalkPreview,
  previewCrossings,
  previewMesh,
  vectorsHash,
} from "../scene-crosswalk-preview.js";

const row = (n) => "gms:" + String(n).repeat(26);
const parts = ["1700000000000000001", "1700000000000000002"].map(
  (start_ns) => ({ start_ns, source_vrlog_sha256: "a".repeat(64) }),
);
const site = "test-junction";
const scene = {
  site,
  placement: { record_id: row(1), check: { passed: true } },
  parts: parts.map((part) => ({ header: { ...part, site } })),
  hash: "b".repeat(64),
};
const crossing = {
  id: row(3),
  source_row: row(4),
  label: "East",
  paint: [
    [0, 0, 0, 2, 0.6],
    [0, 3, 0, 5, 0.6],
  ],
  stripe_count: 1,
};
const data = {
  format: "crosswalk-preview-v1",
  site,
  scan_id: "sha256:" + "c".repeat(64),
  accepted_record: row(2),
  published_record: row(1),
  vectors_sha256: scene.hash,
  parts,
  crossings: [crossing],
};

test("preview pins the decoded vectors and every ordered recording down to one nanosecond", async () => {
  assert.equal(
    await vectorsHash("abc"),
    "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
  );
  assert.deepEqual(previewCrossings(JSON.stringify(data), scene), [crossing]);
  for (const change of [
    { format: "other" },
    { site: "next" },
    { scan_id: null },
    { accepted_record: [] },
    { published_record: row(2) },
    { vectors_sha256: "d".repeat(64) },
    { parts: [] },
    { parts: parts.slice().reverse() },
    { parts: [parts[0], { ...parts[1], source_vrlog_sha256: "0".repeat(64) }] },
    { parts: [parts[0], { ...parts[1], start_ns: Number(parts[1].start_ns) }] },
  ])
    assert.throws(() =>
      previewCrossings(JSON.stringify({ ...data, ...change }), scene),
    );
  for (const change of [
    { parts: [] },
    { hash: null },
    { placement: { record_id: row(1) } },
  ])
    assert.throws(() =>
      previewCrossings(JSON.stringify(data), { ...scene, ...change }),
    );
});

test("reject malformed or duplicate spans, unbounded geometry and invalid stripe counts", () => {
  for (const crossings of [
    [],
    [crossing, crossing],
    [crossing, { ...crossing, id: row(7) }],
    ...[
      { label: 1 },
      { id: null },
      { source_row: "?" },
      { paint: [] },
      { stripe_count: 0 },
      { stripe_count: 3 },
      ...[
        [1, 2],
        [0, 0, 0, 0, 1],
        [0, "3", 0, 4, 1],
        [0, 0, 0, 2, -1],
        [0, 0, 0, 60, 1],
        [300, 0, 301, 1, 1],
      ].map((s) => ({ paint: [s] })),
    ].map((x) => [{ ...crossing, ...x }]),
  ])
    assert.throws(() =>
      previewCrossings(JSON.stringify({ ...data, crossings }), scene),
    );
  assert.throws(() =>
    previewCrossings(" ".repeat(65536) + JSON.stringify(data), scene),
  );
});

test("a hole on a stripe edge fails the entire comparison", () => {
  assert.throws(
    () =>
      previewMesh([crossing], createCrosswalkPaint, (x, y) =>
        x > 0 && y === 4 ? null : 1,
      ),
    /surface/,
  );
  const mesh = previewMesh([crossing], createCrosswalkPaint, () => 0);
  assert.equal(mesh.geometry.attributes.position.count, 12);
  mesh.geometry.dispose();
  mesh.material.dispose();
});

test("local paint is explicit, cancellable and cleared on navigation or teardown", () => {
  const input = { focus() {} },
    badge = {},
    status = {},
    action = { focus() {} },
    win = {};
  const panel = {
    ownerDocument: { defaultView: win },
    querySelector: (s) =>
      ({ button: action, textarea: input, output: status })[s],
  };
  let active = 0;
  const dispose = mountCrosswalkPreview({
    panel,
    badge,
    scene,
    on: (el, event, fn) => {
      el[event] = fn;
    },
    apply(spans) {
      active += spans.length;
      return () => active--;
    },
  });
  assert.equal(badge.hidden, true);
  action.click();
  input.value = "{";
  action.click();
  assert.match(status.textContent, /receipt/);
  assert.equal(active, 0);
  input.keydown({ key: "Escape", stopPropagation() {} });
  assert.equal(input.value, "");
  for (const end of [action.click, win.pagehide, dispose]) {
    action.click();
    input.value = JSON.stringify(data);
    action.click();
    assert.equal(active, 1);
    assert.equal(badge.hidden, false);
    assert.equal(input.value, "");
    end();
    assert.equal(active, 0);
    assert.equal(badge.hidden, true);
  }
  assert.equal(panel.hidden, true);
});
