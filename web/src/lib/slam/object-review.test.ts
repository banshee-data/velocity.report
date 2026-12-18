import { readObjectReport, seedCloud } from '#lib/slam/object-review.js';

const block = {
	t_s: 5,
	xy: [2, 3],
	tilt_deg: 4,
	audit: { before: 2, after: 4, test: 6 },
	fit: { status: 'improved', test: 50, before: 25, after: 35, candidate: [2, 3, 90] },
	cloud: [[2, 4]],
	faces: [
		{
			id: 'edge',
			ends: [
				[1, 1],
				[2, 2]
			],
			returns: 5
		}
	]
};
const obj = {
	kind: 'pole',
	xy: [1, 0],
	span_m: [0.2, 0.2],
	points: [[1, 0]],
	split_shift_m: 0.03,
	angle_deg: 5,
	t_s: 5,
	views: 4,
	returns: 45,
	duration_s: 2
};
const example = {
	schema: 'gerardus/route-objects/v1',
	review_only: true,
	source: { export: 'test', epoch_utc: '2026-12-10T01:46:00Z', odometry_sha256: '1'.repeat(64) },
	seed_state: 'REGISTRATION_STATE_FAILED',
	seed_id: 'seed',
	yaw_correction_deg: 1.4,
	origin_lat_lon: [37, -122],
	blocks: [block],
	objects: [obj],
	samples: [{ frame: 2, t_s: 5, p_m: [2, 3, 4], tilt_deg: 4 }]
};

test('inspects the uncorrected cloud about its original centre', () => {
	const report = readObjectReport(example);
	const [point] = seedCloud(report.blocks[0]);
	expect(point[0]).toBeCloseTo(1);
	expect(point[1]).toBeCloseTo(0);
	expect(report.blocks[0].cloud).toEqual([[2, 4]]);
	expect(seedCloud({ ...report.blocks[0], fit: null })).toEqual([[2, 4]]);
});

test.each([
	{ review_only: false },
	{ endpoint_distance_m: { start: -1 } },
	{ inventory_shift_8m: { pole: { east: 2 } } },
	{ samples: [{ ...example.samples[0], nearest_street: 'Test' }] },
	{ objects: [{ ...obj, t_s: 10 }] },
	{ objects: [{ ...obj, kind: 'toString' }] },
	{ objects: [{ ...obj, reference_xy: [0, 0] }] },
	{ objects: [{ ...obj, reference_label: 'Unlinked species' }] },
	{ objects: [{ ...obj, points: [[NaN, 2]] }] },
	{ blocks: [block, block] },
	{ blocks: [{ ...block, audit: { test: 4, before: 5, after: 0 } }] },
	{ blocks: [{ ...block, cloud: [[Infinity, 0]] }] }
])('rejects ambiguous or malformed reviews %j', (change) => {
	expect(() => readObjectReport({ ...example, ...change })).toThrow();
});

test('keeps conflicting endpoints and shifted inventory counts visible', () => {
	const report = readObjectReport({
		...example,
		endpoint_distance_m: { start: 141, end: 2 },
		inventory_shift_8m: { pole: { east: 0, west: 1, north: 2, south: 3 } },
		samples: [{ ...example.samples[0], nearest_street: 'Test', centreline_m: 2 }]
	});
	expect(report.endpoint_distance_m?.start).toBe(141);
	expect(report.inventory_shift_8m?.pole?.south).toBe(3);
});
