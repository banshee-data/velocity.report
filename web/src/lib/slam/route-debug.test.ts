import {
	bandLabel,
	faceArea,
	mapProjector,
	openRouteFiles,
	routeTracks,
	runsOfSamples,
	sampleAt,
	type Sample
} from './route-debug.js';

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
