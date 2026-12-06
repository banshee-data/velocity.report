import {
	bandLabel,
	coverageColour,
	faceArea,
	mapProjector,
	openRouteFiles,
	routeTracks,
	runsOfSamples,
	sampleAt,
	type Sample
} from '#lib/slam/route-debug.js';

const fixture = (name: string, data: unknown) =>
	({
		name,
		size: 1,
		text: async () => JSON.stringify(data)
	}) as File;
const observation = { eligible_m2: 10, supported_m2: 3, supported_share: 0.3 };
const noArea = { eligible_m2: 0, supported_m2: 0, supported_share: null };
const empty = [noArea, noArea];
const edges = [-3, 0, 3, 6, 9, 12, 15];
const bands = [...empty, observation, ...Array.from({ length: 5 }, () => noArea)];
const source = {
	run_sha256: 'manifest',
	frames_sha256: 'frames',
	bridge_run_id: 'run'
};
const coverage = {
	schema: 'gerardus/route-facade-coverage/v1',
	...source,
	frame: 'site',
	arm: 'b_only',
	origin_lat_lon: [37.8, -122.4],
	height_datum: 'mapped-ground',
	motion_window_s: [0, 2],
	thresholds: { height_band_edges_m: edges },
	area: observation,
	by_height: bands,
	buildings: {
		b: {
			area: observation,
			by_height: bands,
			faces: [{ a_m: [1, 1], b_m: [2, 1], area: observation, by_height: bands }]
		}
	},
	evaluated_elapsed_share: 1,
	skipped_intervals: [],
	missing_footprint_cells: []
};
const sample = (
	frame: number,
	p_m: Sample['p_m'],
	q_wxyz: Sample['q_wxyz'] = [1, 0, 0, 0]
): Sample => ({ frame, t_s: frame / 10, p_m, q_wxyz });
const trajectory = (frame: string, samples: Sample[], fingerprint = source) => ({
	schema: 'velocity.report/ego-trajectory/v0',
	frame,
	epoch_utc: '2026-11-01T00:00:00Z',
	time_scale: 'session_seconds',
	source: fingerprint,
	samples
});

test('reads per-face bands, keeps empty denominators distinct from zero support and accepts legacy reports', async () => {
	const route = await openRouteFiles([fixture('coverage.json', coverage)]);
	const report = route.coverage[0];
	expect(bandLabel(report.edges, 0)).toBe('< -3 m');
	expect(bandLabel(report.edges, 6)).toBe('12 to 15 m');
	expect(bandLabel(report.edges, 7)).toBe('15+ m');
	expect(faceArea(report.buildings.b.faces[0], 1)).toEqual(noArea);
	expect(faceArea(report.buildings.b.faces[0], 2)).toEqual(observation);
	const legacy = await openRouteFiles([
		fixture('coverage.json', {
			...coverage,
			schema: 'gerardus/route-facade-coverage/v0',
			thresholds: { height_band_edges_m: [3] },
			by_height: [observation, noArea],
			buildings: {
				b: {
					area: observation,
					by_height: [observation, noArea],
					faces: [{ a_m: [1, 1], b_m: [2, 1], area: observation }]
				}
			}
		})
	]);
	expect(faceArea(legacy.coverage[0].buildings.b.faces[0], 0)).toBeUndefined();
	expect(faceArea(legacy.coverage[0].buildings.b.faces[0], -1)).toEqual(observation);
});

test('detects incompatible provenance on incremental loads and validates bands', async () => {
	const local = fixture('odometry.json', trajectory('local', [sample(0, [0, 0, 0])]));
	const route = await openRouteFiles([local]);
	await expect(
		openRouteFiles(
			[
				fixture('coverage.json', {
					...coverage,
					frames_sha256: 'different'
				})
			],
			route
		)
	).rejects.toThrow('different runs');
	await expect(
		openRouteFiles([
			fixture('coverage.json', {
				...coverage,
				by_height: [observation]
			})
		])
	).rejects.toThrow('unsupported Gerardus format');
	const existing = await openRouteFiles([fixture('coverage.json', coverage)]);
	await expect(
		openRouteFiles(
			[
				fixture('coverage.json', {
					...coverage,
					bridge_run_id: 'another'
				})
			],
			existing
		)
	).rejects.toThrow('different runs');
});

test('places pass paths with the shared pose and converts east and north to geographic coordinates', async () => {
	const root = Math.SQRT1_2;
	const route = await openRouteFiles([
		fixture('odometry.json', trajectory('local', [sample(0, [10, 0, 0]), sample(1, [11, 0, 0])])),
		fixture('solved-b_only.json', trajectory('site', [sample(0, [0, 20, 1], [root, 0, 0, root])])),
		fixture('coverage.json', coverage)
	]);
	const { tracks, origin } = routeTracks(route, 'b_only');
	expect(tracks[0].points[0].p_m).toEqual([0, 20, 1]);
	expect(tracks[0].points[1].p_m[0]).toBeCloseTo(0);
	expect(tracks[0].points[1].p_m[1]).toBeCloseTo(21);
	expect(origin).toEqual([37.8, -122.4]);
	const project = mapProjector(origin);
	expect(project([0, 0])[0]).toBeCloseTo(37.8, 10);
	expect(project([0, 0])[1]).toBeCloseTo(-122.4, 10);
	expect(project([10, 0])[1]).toBeGreaterThan(-122.4);
	expect(project([0, 10])[0]).toBeGreaterThan(37.8);
	expect(mapProjector()([10, 20])).toEqual([20, 10]);
});

test('preserves registration holes in the drawn track and cursor', () => {
	const points = [sample(0, [0, 0, 0]), sample(1, [0, 0, 0]), sample(4, [0, 0, 0])];
	expect(runsOfSamples(points, 0.15).map((part) => part.length)).toEqual([2, 1]);
	expect(sampleAt(points, 0.11, 0.05)?.frame).toBe(1);
	expect(sampleAt(points, 0.25, 0.05)).toBeUndefined();
});

const graph = {
	schema: 'gerardus/route-graph/v0',
	frame_id: 'site',
	epoch_utc: '2026-11-01T00:00:00Z',
	bridge_run_id: 'run',
	export: '/local/route/export',
	origin_lat_deg: 37.8,
	origin_lon_deg: -122.4
};
const passStats = {
	registered_share: 0.9,
	path_length_m: 20,
	rms_turning_m: 0.05,
	rms_straight_m: null
};
const bridge = {
	schema: 'gerardus/route-bridge-report/v0',
	...source,
	export: graph.export,
	window_s: [0, 2],
	rotation_hz: 10,
	pass1: passStats,
	pass2: passStats,
	reverse: { end_disagreement_m: 1, max_disagreement_m: 2 },
	handovers: { end: { passed: false, p75_m: 0.2, reason: 'residual' } },
	notes: ['one endpoint failed']
};

test('links the run graph, bridge, reverse trajectory and selected wall reports', async () => {
	const rotations = [{ frame: 0, t: 0, registered: true, rank: 6, keyframe: true }];
	const route = await openRouteFiles([
		fixture('graph.json', graph),
		fixture('bridge.json', bridge),
		fixture('rotations.json', rotations),
		fixture('odometry.json', trajectory('local', [sample(0, [0, 0, 0])])),
		fixture('odometry-reverse.json', trajectory('local', [sample(0, [0, 0, 0])])),
		fixture('solved-b_only.json', trajectory('site', [sample(0, [1, 2, 3])])),
		fixture('coverage.json', coverage),
		fixture('coverage-sensor.json', { ...coverage, height_datum: 'nearest-sensor' })
	]);
	expect(route.label).toBe('route / export');
	expect(route.rotations).toEqual(rotations);
	expect(route.bridge?.handovers.end.passed).toBe(false);
	expect(route.coverage).toHaveLength(2);
	expect(routeTracks(route, 'b_only').tracks.map((t) => t.id)).toEqual([
		'pass2',
		'reverse',
		'b_only'
	]);
	const local = routeTracks(route, '');
	expect(local.origin).toBeUndefined();
	expect(local.tracks).toHaveLength(2);
	expect(local.tracks[1].points[0].p_m).toEqual([0, 0, 0]);
});

test('keeps unplaced and unpaired traces out of the geographic overlay', async () => {
	const route = await openRouteFiles([
		fixture('graph.json', graph),
		fixture('odometry.json', trajectory('local', [sample(0, [1, 2, 3])])),
		fixture('solved-b_only.json', trajectory('site', [sample(3, [4, 5, 6])]))
	]);
	expect(routeTracks(route, 'b_only').tracks.map((t) => t.id)).toEqual(['b_only']);
	expect(routeTracks(route, '').tracks.map((t) => t.id)).toEqual(['pass2']);
	await expect(
		openRouteFiles([
			fixture('graph.json', graph),
			fixture('solved-b_only.json', trajectory('other-site', [sample(0, [1, 2, 3])]))
		])
	).rejects.toThrow('coordinate frame');
	await expect(
		openRouteFiles([
			fixture('graph.json', { ...graph, origin_lat_deg: 51.5 }),
			fixture('coverage.json', coverage)
		])
	).rejects.toThrow('site frames');
});

test.each([
	['graph.json', { ...graph, origin_lon_deg: 239 }],
	['bridge.json', { ...bridge, pass2: { ...passStats, registered_share: 9 } }],
	['rotations.json', [{ frame: 0, t: 'zero', rank: 6, registered: true, keyframe: true }]],
	['odometry.json', trajectory('local', [sample(0, [0, 0, 0], [0, 0, 0, 0])])],
	['odometry-pass1.json', trajectory('local', [sample(0, [0, 0, 0]), sample(0, [1, 0, 0])])],
	['coverage.json', { ...coverage, origin_lat_lon: [37.8] }],
	['coverage.json', { ...coverage, skipped_intervals: [{ reason: 'clock', from_s: 2, to_s: 1 }] }],
	[
		'coverage.json',
		{ ...coverage, buildings: { b: { ...coverage.buildings.b, faces: [] }, bad: {} } }
	]
])('rejects a malformed %s artifact', async (name, value) => {
	await expect(openRouteFiles([fixture(name, value)])).rejects.toThrow(
		'unsupported Gerardus format'
	);
});

test('reports unknown and oversized local files and uses distinct coverage colours', async () => {
	await expect(openRouteFiles([fixture('segment.las', {})])).rejects.toThrow(
		'Choose a Gerardus run folder'
	);
	await expect(
		openRouteFiles([{ ...fixture('coverage.json', {}), size: 129 * 1024 * 1024 } as File])
	).rejects.toThrow('exceeds 128 MiB');
	expect(bandLabel([3, 6, 12], 0)).toBe('0 to 3 m');
	expect(new Set([null, 0, 0.05, 0.2, 0.5].map(coverageColour)).size).toBe(5);
});

test('keeps reports for different replay strides on the same bridge and datum', async () => {
	const paired = (azimuth_stride: number) => ({
		...coverage,
		replay: { azimuth_stride, run_sha256: `replay-${azimuth_stride}`, frames_sha256: 'clock' },
		area: { ...coverage.area, three_view_m2: 8 }
	});
	const route = await openRouteFiles([
		fixture('coverage-stride4.json', paired(4)),
		fixture('coverage-stride1.json', paired(1)),
		fixture('coverage-stride4-copy.json', paired(4))
	]);
	expect(route.coverage.map((report) => report.replay?.azimuth_stride)).toEqual([1, 4]);
	expect(route.coverage[1].area.three_view_m2).toBe(8);
});
