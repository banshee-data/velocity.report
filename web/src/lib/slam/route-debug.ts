export const PASSES = {
	pass1: { label: 'Pass 1', colour: '#f59e0b', file: 'odometry-pass1.json' },
	pass2: { label: 'Pass 2', colour: '#38bdf8', file: 'odometry.json' },
	reverse: {
		label: 'Reverse',
		colour: '#c084fc',
		file: 'odometry-reverse.json'
	},
	a_only: {
		label: 'Start anchor',
		colour: '#2dd4bf',
		file: 'solved-a_only.json'
	},
	b_only: {
		label: 'End anchor',
		colour: '#2dd4bf',
		file: 'solved-b_only.json'
	},
	a_b: { label: 'Both anchors', colour: '#2dd4bf', file: 'solved-a_b.json' }
} as const;

export type Pass = keyof typeof PASSES;
export type Arm = 'a_only' | 'b_only' | 'a_b';
export type Point2 = [number, number];
type Point3 = [number, number, number];
type Quaternion = [number, number, number, number];
type Json = Record<string, unknown>;

export type Sample = {
	frame: number;
	t_s: number;
	p_m: Point3;
	q_wxyz: Quaternion;
	quality?: {
		residual_m?: number;
		inlier_fraction?: number;
		sigma_pos_m?: number;
	};
};

type Trajectory = {
	frame: string;
	epoch_utc: string;
	source: Record<string, string>;
	samples: Sample[];
};
type Graph = {
	frame_id: string;
	epoch_utc: string;
	bridge_run_id?: string;
	export?: string;
	origin?: Point2;
};
export type Rotation = {
	frame: number;
	t: number;
	registered: boolean;
	rank: number;
	keyframe: boolean;
};
export type Area = {
	eligible_m2: number;
	supported_m2: number;
	three_view_m2?: number;
	supported_share: number | null;
};
export type Face = { a_m: Point2; b_m: Point2; area: Area; by_height?: Area[] };
export type Building = { area: Area; by_height: Area[]; faces: Face[] };
export type Gap = {
	reason: string;
	first_frame: number;
	last_frame: number;
	from_s: number;
	to_s: number;
};
export type Coverage = {
	arm: Arm;
	bridge_run_id: string;
	frame: string;
	run_sha256: string;
	frames_sha256: string;
	origin_lat_lon: Point2;
	motion_window_s: Point2;
	area: Area;
	by_height: Area[];
	edges: number[];
	height_datum: 'mapped-ground' | 'nearest-sensor';
	cell_m: number;
	replay?: { azimuth_stride: number; run_sha256: string; frames_sha256: string };
	buildings: Record<string, Building>;
	skipped_intervals: Gap[];
	evaluated_elapsed_share: number;
	missing_footprint_cells: string[];
};
type PassStats = {
	registered_share: number;
	rms_turning_m: number | null;
	rms_straight_m: number | null;
	path_length_m: number;
};
type Handover = {
	passed: boolean;
	separation?: number;
	p75_m?: number;
	closure_m?: number | null;
	reason?: string;
};
export type Bridge = {
	bridge_run_id?: string;
	run_sha256?: string;
	frames_sha256?: string;
	export: string;
	window_s: Point2;
	rotation_hz: number;
	pass1: PassStats;
	pass2: PassStats;
	reverse: {
		end_disagreement_m: number | null;
		max_disagreement_m: number | null;
	};
	handovers: Record<string, Handover>;
	notes: string[];
};
export type Route = {
	graph?: Graph;
	bridge?: Bridge;
	tracks: Partial<Record<Pass, Trajectory>>;
	coverage: Coverage[];
	rotations: Rotation[];
	label: string;
};
export type Track = { id: Pass; points: Sample[] };

export function emptyRoute(): Route {
	return { tracks: {}, coverage: [], rotations: [], label: '' };
}

const trajectoryFiles = Object.entries(PASSES) as [Pass, (typeof PASSES)[Pass]][];
const MAX_ARTIFACT_BYTES = 128 * 1024 * 1024;
const object = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const vector = (v: unknown, length: number): v is number[] =>
	Array.isArray(v) && v.length === length && v.every(finite);
const series = (v: unknown): v is number[] =>
	Array.isArray(v) &&
	v.length > 0 &&
	v.every((item, i) => finite(item) && (i === 0 || item > v[i - 1]));
const windowPair = (v: unknown): v is Point2 => vector(v, 2) && v[0] < v[1];
const ratio = (v: unknown): v is number => finite(v) && v >= 0 && v <= 1;
const area = (v: unknown): v is Area =>
	object(v) &&
	finite(v.eligible_m2) &&
	v.eligible_m2 >= 0 &&
	finite(v.supported_m2) &&
	v.supported_m2 >= 0 &&
	v.supported_m2 <= v.eligible_m2 + 1e-8 &&
	(v.three_view_m2 === undefined ||
		(finite(v.three_view_m2) && v.three_view_m2 >= 0 && v.three_view_m2 <= v.eligible_m2 + 1e-8)) &&
	(v.eligible_m2 === 0 ? v.supported_share === null : ratio(v.supported_share));
const latLon = (v: unknown): v is Point2 =>
	vector(v, 2) && Math.abs(v[0]) < 90 && Math.abs(v[1]) <= 180;
const strings = (v: unknown): v is string[] =>
	Array.isArray(v) && v.every((s) => typeof s === 'string');

export function coverageKey(report: Coverage): string {
	return JSON.stringify([
		report.arm,
		report.height_datum,
		report.motion_window_s,
		report.cell_m,
		report.replay?.run_sha256,
		report.replay?.frames_sha256
	]);
}

function readCoverage(value: Json): Coverage | undefined {
	const legacy = value.schema === 'gerardus/route-facade-coverage/v0';
	if (!(legacy || value.schema === 'gerardus/route-facade-coverage/v1')) return;
	const edges = object(value.thresholds) ? value.thresholds.height_band_edges_m : undefined;
	const height_datum = legacy ? 'mapped-ground' : value.height_datum;
	if (
		!series(edges) ||
		(height_datum !== 'mapped-ground' && height_datum !== 'nearest-sensor') ||
		(value.arm !== 'a_only' && value.arm !== 'b_only' && value.arm !== 'a_b') ||
		typeof value.frame !== 'string' ||
		typeof value.bridge_run_id !== 'string' ||
		typeof value.run_sha256 !== 'string' ||
		typeof value.frames_sha256 !== 'string' ||
		!latLon(value.origin_lat_lon) ||
		!windowPair(value.motion_window_s) ||
		!area(value.area) ||
		!ratio(value.evaluated_elapsed_share) ||
		!strings(value.missing_footprint_cells) ||
		!object(value.buildings) ||
		!Array.isArray(value.skipped_intervals)
	)
		return;
	const bands = (v: unknown): boolean =>
		Array.isArray(v) && v.length === edges.length + 1 && v.every(area);
	const face = (v: unknown): boolean =>
		object(v) &&
		vector(v.a_m, 2) &&
		vector(v.b_m, 2) &&
		area(v.area) &&
		(legacy ? v.by_height === undefined || bands(v.by_height) : bands(v.by_height));
	const building = (v: unknown): boolean =>
		object(v) &&
		area(v.area) &&
		bands(v.by_height) &&
		Array.isArray(v.faces) &&
		v.faces.every(face);
	const gap = (v: unknown): boolean =>
		object(v) &&
		typeof v.reason === 'string' &&
		Number.isInteger(v.first_frame) &&
		Number.isInteger(v.last_frame) &&
		finite(v.from_s) &&
		finite(v.to_s) &&
		v.from_s <= v.to_s;
	if (
		!bands(value.by_height) ||
		!Object.values(value.buildings).every(building) ||
		!value.skipped_intervals.every(gap)
	)
		return;
	const cell_m = object(value.thresholds) ? (value.thresholds.cell_m ?? 0.5) : 0.5;
	const replay = value.replay;
	if (!finite(cell_m) || cell_m <= 0) return;
	if (
		replay !== undefined &&
		(!object(replay) ||
			!finite(replay.azimuth_stride) ||
			!Number.isInteger(replay.azimuth_stride) ||
			replay.azimuth_stride < 1 ||
			typeof replay.run_sha256 !== 'string' ||
			typeof replay.frames_sha256 !== 'string')
	)
		return;
	return { ...value, edges, height_datum, cell_m } as unknown as Coverage;
}

function readTrajectory(value: Json): Trajectory | undefined {
	if (
		value.schema !== 'velocity.report/ego-trajectory/v0' ||
		value.time_scale !== 'session_seconds' ||
		typeof value.frame !== 'string' ||
		typeof value.epoch_utc !== 'string' ||
		!object(value.source) ||
		!Object.values(value.source).every((v) => typeof v === 'string') ||
		!Array.isArray(value.samples)
	)
		return;
	let frame = -1,
		time = -Infinity;
	for (const sample of value.samples) {
		if (
			!object(sample) ||
			!finite(sample.frame) ||
			!Number.isInteger(sample.frame) ||
			sample.frame <= frame ||
			!finite(sample.t_s) ||
			sample.t_s <= time ||
			!vector(sample.p_m, 3) ||
			!vector(sample.q_wxyz, 4) ||
			Math.abs(Math.hypot(...sample.q_wxyz) - 1) > 1e-5 ||
			(sample.quality !== undefined &&
				(!object(sample.quality) || !Object.values(sample.quality).every(finite)))
		)
			return;
		frame = sample.frame;
		time = sample.t_s;
	}
	return value as unknown as Trajectory;
}

function readGraph(value: Json): Graph | undefined {
	if (
		value.schema !== 'gerardus/route-graph/v0' ||
		typeof value.frame_id !== 'string' ||
		typeof value.epoch_utc !== 'string' ||
		(value.bridge_run_id != null && typeof value.bridge_run_id !== 'string')
	)
		return;
	const pair = [value.origin_lat_deg, value.origin_lon_deg];
	if (!pair.every((v) => v == null) && !latLon(pair)) return;
	return {
		frame_id: value.frame_id,
		epoch_utc: value.epoch_utc,
		bridge_run_id: typeof value.bridge_run_id === 'string' ? value.bridge_run_id : undefined,
		export: typeof value.export === 'string' ? value.export : undefined,
		origin: latLon(pair) ? pair : undefined
	};
}

function readBridge(value: Json): Bridge | undefined {
	const nullable = (v: unknown) => v === null || finite(v);
	const pass = (v: unknown) =>
		object(v) &&
		ratio(v.registered_share) &&
		finite(v.path_length_m) &&
		nullable(v.rms_turning_m) &&
		nullable(v.rms_straight_m);
	if (
		value.schema !== 'gerardus/route-bridge-report/v0' ||
		typeof value.export !== 'string' ||
		!windowPair(value.window_s) ||
		!finite(value.rotation_hz) ||
		value.rotation_hz <= 0 ||
		!pass(value.pass1) ||
		!pass(value.pass2) ||
		!object(value.reverse) ||
		!nullable(value.reverse.end_disagreement_m) ||
		!nullable(value.reverse.max_disagreement_m) ||
		!object(value.handovers) ||
		!strings(value.notes)
	)
		return;
	const handover = (v: unknown) =>
		object(v) &&
		typeof v.passed === 'boolean' &&
		['separation', 'p75_m', 'closure_m'].every((key) => v[key] === undefined || nullable(v[key])) &&
		(v.reason === undefined || typeof v.reason === 'string');
	if (!Object.values(value.handovers).every(handover)) return;
	return value as unknown as Bridge;
}

function sameOrigin(a: Point2, b: Point2): boolean {
	return Math.abs(a[0] - b[0]) < 1e-8 && Math.abs(a[1] - b[1]) < 1e-8;
}

function verifyRun(route: Route, previous: Route) {
	const { graph, bridge, tracks, coverage } = route;
	const firstCoverage = coverage[0];
	const allTracks = Object.values(tracks);
	const historical = [...Object.values(previous.tracks), ...allTracks];
	const same = (...values: (string | undefined)[]) => new Set(values.filter(Boolean)).size <= 1;
	const sources = [...coverage, ...previous.coverage, bridge, previous.bridge];
	if (
		!same(
			graph?.bridge_run_id,
			previous.graph?.bridge_run_id,
			...sources.map((x) => x?.bridge_run_id),
			...historical.map((t) => t.source.bridge_run_id)
		) ||
		!same(...sources.map((x) => x?.run_sha256), ...historical.map((t) => t.source.run_sha256)) ||
		!same(
			...sources.map((x) => x?.frames_sha256),
			...historical.map((t) => t.source.frames_sha256)
		) ||
		!same(
			graph?.export,
			previous.graph?.export,
			bridge?.export,
			previous.bridge?.export,
			...historical.map((t) => t.source.export)
		) ||
		!same(graph?.epoch_utc, previous.graph?.epoch_utc, ...historical.map((t) => t.epoch_utc))
	)
		throw new Error(
			'The selected files reference different runs. Clear this session before opening another.'
		);
	if (
		firstCoverage &&
		!coverage.every(
			(c) =>
				c.frame === firstCoverage.frame &&
				sameOrigin(c.origin_lat_lon, firstCoverage.origin_lat_lon)
		)
	) {
		throw new Error('The coverage reports use different site frames.');
	}
	for (const [id, track] of Object.entries(tracks)) {
		const placed = id === 'a_only' || id === 'b_only' || id === 'a_b';
		const frame = graph?.frame_id ?? firstCoverage?.frame;
		if ((placed && frame && track.frame !== frame) || (!placed && track.frame !== 'local')) {
			throw new Error('A trajectory uses a different coordinate frame.');
		}
	}
	if (
		firstCoverage &&
		graph &&
		(firstCoverage.frame !== graph.frame_id ||
			!graph.origin ||
			!sameOrigin(firstCoverage.origin_lat_lon, graph.origin))
	) {
		throw new Error('The coverage report and graph use different site frames.');
	}
}

export async function openRouteFiles(
	files: File[],
	existing: Route = emptyRoute()
): Promise<Route> {
	const next: Route = {
		...existing,
		tracks: { ...existing.tracks },
		coverage: [...existing.coverage]
	};
	let loaded = 0;
	for (const file of files) {
		const pass = trajectoryFiles.find(([, pass]) => file.name === pass.file)?.[0];
		const survey = /^coverage(?:[-_.].+)?\.json$/i.test(file.name);
		if (!pass && !survey && !['graph.json', 'bridge.json', 'rotations.json'].includes(file.name))
			continue;
		if (file.size > MAX_ARTIFACT_BYTES) throw new Error(`${file.name} exceeds 128 MiB.`);
		try {
			const value: unknown = JSON.parse(await file.text());
			if (file.name === 'rotations.json') {
				if (
					!Array.isArray(value) ||
					!value.every(
						(r) =>
							object(r) &&
							Number.isInteger(r.frame) &&
							finite(r.t) &&
							typeof r.registered === 'boolean' &&
							finite(r.rank) &&
							typeof r.keyframe === 'boolean'
					)
				)
					throw new Error();
				next.rotations = value as Rotation[];
			} else {
				if (!object(value)) throw new Error();
				if (survey) {
					const report = readCoverage(value);
					if (!report) throw new Error();
					next.coverage = next.coverage.filter((c) => coverageKey(c) !== coverageKey(report));
					next.coverage.push(report);
				} else if (pass) {
					const track = readTrajectory(value);
					if (!track) throw new Error();
					next.tracks[pass] = track;
				} else if (file.name === 'graph.json') {
					next.graph = readGraph(value);
					if (!next.graph) throw new Error();
				} else {
					next.bridge = readBridge(value);
					if (!next.bridge) throw new Error();
				}
			}
			loaded++;
		} catch {
			throw new Error(`${file.name} has an invalid or unsupported Gerardus format.`);
		}
	}
	if (loaded === 0) throw new Error('Choose a Gerardus run folder or one of its JSON reports.');
	verifyRun(next, existing);
	const exportPath = next.graph?.export ?? next.bridge?.export ?? next.tracks.pass2?.source.export;
	next.label =
		exportPath?.split(/[\\/]/).filter(Boolean).slice(-2).join(' / ') ??
		(existing.label || files[0]?.webkitRelativePath?.split('/')[0] || 'Local SLAM run');
	return next;
}

export function bandLabel(edges: number[], index: number): string {
	if (index === 0) return edges[0] > 0 ? `0 to ${edges[0]} m` : `< ${edges[0]} m`;
	if (index === edges.length) return `${edges[index - 1]}+ m`;
	return `${edges[index - 1]} to ${edges[index]} m`;
}

export function faceArea(face: Face, band: number): Area | undefined {
	return band < 0 ? face.area : face.by_height?.[band];
}

export function coverageColour(share: number | null | undefined): string {
	if (share == null) return '#6b7280';
	if (share === 0) return '#e55a65';
	if (share < 0.1) return '#f59e0b';
	if (share < 0.3) return '#f4d35e';
	return '#4ade80';
}

const rotate = ([w, x, y, z]: Quaternion, [a, b, c]: Point3): Point3 => {
	const u = 2 * (y * c - z * b),
		v = 2 * (z * a - x * c),
		t = 2 * (x * b - y * a);
	return [a + w * u + y * t - z * v, b + w * v + z * u - x * t, c + w * t + x * v - y * u];
};

export function routeTracks(route: Route, arm: Arm | ''): { tracks: Track[]; origin?: Point2 } {
	const placed = arm ? route.tracks[arm] : undefined;
	const survey = route.coverage.find((c) => c.arm === arm);
	const origin = survey?.origin_lat_lon ?? (placed ? route.graph?.origin : undefined);
	const reference =
		route.tracks.pass2?.samples ??
		route.tracks.pass1?.samples ??
		route.tracks.reverse?.samples ??
		[];
	const placedByFrame = new Map(placed?.samples.map((s) => [s.frame, s]));
	const before = reference.find((s) => placedByFrame.has(s.frame));
	const after = before ? placedByFrame.get(before.frame) : undefined;
	const tracks: Track[] = [];
	for (const id of ['pass1', 'pass2', 'reverse'] as const) {
		const points = route.tracks[id]?.samples;
		if (!points?.length || ((origin || placed) && (!before || !after))) continue;
		if (!before || !after) {
			tracks.push({ id, points });
			continue;
		}
		const [w, x, y, z] = before.q_wxyz;
		const offsets = points.map((s): Sample => {
			const delta: Point3 = [
				s.p_m[0] - before.p_m[0],
				s.p_m[1] - before.p_m[1],
				s.p_m[2] - before.p_m[2]
			];
			const [a, b, c] = rotate(after.q_wxyz, rotate([w, -x, -y, -z], delta));
			return {
				...s,
				p_m: [after.p_m[0] + a, after.p_m[1] + b, after.p_m[2] + c]
			};
		});
		tracks.push({ id, points: offsets });
	}
	if (arm && placed?.samples.length) tracks.push({ id: arm, points: placed.samples });
	return { tracks, origin };
}

export function runsOfSamples(points: Sample[], maxGap: number): Sample[][] {
	const parts: Sample[][] = [];
	for (const [i, s] of points.entries()) {
		const prior = points[i - 1];
		if (!prior || s.frame > prior.frame + 1 || s.t_s - prior.t_s > maxGap) parts.push([]);
		parts[parts.length - 1].push(s);
	}
	return parts;
}

export function sampleAt(points: Sample[], time: number, tolerance: number): Sample | undefined {
	let lo = 0,
		hi = points.length;
	while (lo < hi) {
		const mid = (lo + hi) >>> 1;
		if (points[mid].t_s < time) lo = mid + 1;
		else hi = mid;
	}
	const a = points[lo - 1],
		b = points[lo];
	const sample = !a || (b && b.t_s - time < time - a.t_s) ? b : a;
	return sample && Math.abs(sample.t_s - time) <= tolerance ? sample : undefined;
}

/** Converts Gerardus's GRS80 tangent plane to geographic coordinates for Leaflet. */
export function mapProjector(origin?: Point2) {
	if (!origin) return ([x, y]: Point2 | Point3): Point2 => [y, x];
	const r = Math.PI / 180,
		a = 6378137,
		f = 1 / 298.257222101,
		e2 = f * (2 - f);
	const [lat, lon] = origin.map((v) => v * r);
	const sin = Math.sin(lat),
		cos = Math.cos(lat);
	const n = a / Math.sqrt(1 - e2 * sin * sin);
	return ([east, north, up = 0]: Point2 | Point3): Point2 => {
		// ECEF rotated about the Earth's axis by -lon.
		const x = (n + up) * cos - sin * north,
			z = (n * (1 - e2) + up) * sin + cos * north;
		const rho = Math.hypot(x, east);
		let phi = Math.atan2(z, rho * (1 - e2));
		for (let i = 0; i < 5; i++) {
			const s = Math.sin(phi);
			phi = Math.atan2(z + (a * e2 * s) / Math.sqrt(1 - e2 * s * s), rho);
		}
		return [phi / r, (lon + Math.atan2(east, x)) / r];
	};
}
