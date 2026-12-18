import type { Point2 } from './route-debug.js';

export const categories = {
	tree: { label: 'Trees', colour: '#66db91' },
	pole: { label: 'Poles', colour: '#ffbc5e' },
	'parked-car': { label: 'Parked cars', colour: '#cb9cfc' }
};
export type Kind = keyof typeof categories;
export type Candidate = {
	kind: Kind;
	xy: Point2;
	span_m: Point2;
	points: Point2[];
	split_shift_m: number;
	angle_deg: number;
	t_s: number;
	views: number;
	duration_s: number;
	returns: number;
	reference?: string;
	reference_label?: string;
	reference_xy?: Point2;
	distance_m?: number;
};
export type Block = {
	t_s: number;
	xy: Point2;
	tilt_deg: number;
	audit: { before: number; after: number; test: number };
	fit: null | {
		status: 'improved' | 'seed-only';
		test: number;
		before: number;
		after: number;
		candidate: null | [number, number, number];
	};
	cloud: Point2[];
	faces: { id: string; ends: [Point2, Point2]; returns: number }[];
};
export type ObjectReport = {
	schema: 'gerardus/route-objects/v1';
	review_only: true;
	source: {
		export: string;
		epoch_utc: string;
		odometry_sha256: string;
		seed_shift_m?: Point2;
		straight_body_course?: { mean_deg: number; samples: number } | null;
	};
	seed_state: string;
	seed_id: string;
	yaw_correction_deg: number;
	origin_lat_lon: Point2;
	endpoint_distance_m?: { start?: number; end?: number };
	inventory_shift_8m?: Partial<
		Record<'tree' | 'pole', Record<'east' | 'west' | 'north' | 'south', number>>
	>;
	blocks: Block[];
	objects: Candidate[];
	samples: {
		frame: number;
		t_s: number;
		p_m: [number, number, number];
		tilt_deg: number;
		check_error_m?: number;
		nearest_street?: string;
		centreline_m?: number;
	}[];
};

const record = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const vector = (v: unknown, n = 2) =>
	Array.isArray(v) && v.length === n && v.every(Number.isFinite);
const count = (v: unknown): v is number =>
	typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;
const distance = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v >= 0;
function validControls(value: unknown) {
	return (
		record(value) &&
		Object.entries(value).every(
			([kind, shifts]) =>
				(kind === 'tree' || kind === 'pole') &&
				record(shifts) &&
				['east', 'west', 'north', 'south'].every((key) => count(shifts[key]))
		)
	);
}
function validBlock(block: unknown) {
	if (
		!record(block) ||
		!record(block.audit) ||
		!count(block.audit.test) ||
		!count(block.audit.before) ||
		block.audit.before > block.audit.test ||
		!count(block.audit.after) ||
		block.audit.after > block.audit.test ||
		!Number.isFinite(block.t_s) ||
		!Number.isFinite(block.tilt_deg) ||
		!vector(block.xy) ||
		!Array.isArray(block.cloud) ||
		!block.cloud.every((p: unknown) => vector(p)) ||
		!Array.isArray(block.faces) ||
		!block.faces.every(
			(face: unknown) =>
				record(face) &&
				typeof face.id === 'string' &&
				Array.isArray(face.ends) &&
				face.ends.length === 2 &&
				face.ends.every((end: unknown) => vector(end)) &&
				count(face.returns)
		)
	)
		return false;
	const fit = block.fit;
	return (
		fit === null ||
		(record(fit) &&
			count(fit.test) &&
			fit.test > 0 &&
			count(fit.before) &&
			fit.before <= fit.test &&
			count(fit.after) &&
			fit.after <= fit.test &&
			((fit.status === 'improved' && vector(fit.candidate, 3) && fit.after > fit.before) ||
				(fit.status === 'seed-only' && fit.after === fit.before)))
	);
}

export function readObjectReport(value: unknown): ObjectReport {
	if (
		!record(value) ||
		value.schema !== 'gerardus/route-objects/v1' ||
		value.review_only !== true ||
		!record(value.source) ||
		typeof value.source.export !== 'string' ||
		typeof value.source.epoch_utc !== 'string' ||
		typeof value.source.odometry_sha256 !== 'string' ||
		(value.source.seed_shift_m !== undefined && !vector(value.source.seed_shift_m)) ||
		(value.endpoint_distance_m !== undefined &&
			(!record(value.endpoint_distance_m) ||
				!Object.entries(value.endpoint_distance_m).every(
					([key, d]) => (key === 'start' || key === 'end') && distance(d)
				))) ||
		(value.inventory_shift_8m !== undefined && !validControls(value.inventory_shift_8m)) ||
		(value.source.straight_body_course != null &&
			(!record(value.source.straight_body_course) ||
				!Number.isFinite(value.source.straight_body_course.mean_deg) ||
				!count(value.source.straight_body_course.samples))) ||
		!/^[a-f0-9]{64}$/.test(value.source.odometry_sha256) ||
		typeof value.seed_state !== 'string' ||
		!Number.isFinite(value.yaw_correction_deg) ||
		typeof value.seed_id !== 'string' ||
		!vector(value.origin_lat_lon) ||
		!Array.isArray(value.blocks) ||
		!value.blocks.length ||
		!value.blocks.every(validBlock) ||
		!Array.isArray(value.samples) ||
		!value.samples.length ||
		!value.samples.every(
			(p: unknown) =>
				record(p) &&
				Number.isFinite(p.t_s) &&
				count(p.frame) &&
				((p.nearest_street === undefined && p.centreline_m === undefined) ||
					(typeof p.nearest_street === 'string' && distance(p.centreline_m))) &&
				(p.check_error_m === undefined || Number.isFinite(p.check_error_m)) &&
				vector(p.p_m, 3) &&
				Number.isFinite(p.tilt_deg)
		) ||
		!Array.isArray(value.objects) ||
		!value.objects.every(
			(obj: unknown) =>
				record(obj) &&
				typeof obj.kind === 'string' &&
				Object.hasOwn(categories, obj.kind) &&
				vector(obj.xy) &&
				vector(obj.span_m) &&
				Array.isArray(obj.points) &&
				obj.points.every((p: unknown) => vector(p)) &&
				Number.isFinite(obj.split_shift_m) &&
				count(obj.returns) &&
				count(obj.views) &&
				Number.isFinite(obj.t_s) &&
				Number.isFinite(obj.angle_deg) &&
				Number.isFinite(obj.duration_s) &&
				(obj.reference_label === undefined ||
					(typeof obj.reference_label === 'string' && typeof obj.reference === 'string')) &&
				((obj.reference === undefined &&
					obj.reference_xy === undefined &&
					obj.distance_m === undefined) ||
					(typeof obj.reference === 'string' &&
						vector(obj.reference_xy) &&
						distance(obj.distance_m)))
		)
	) {
		throw new Error('Choose a Gerardus route object review file.');
	}
	const report = value as unknown as ObjectReport;
	const times = new Set(report.blocks.map((block) => block.t_s));
	if (times.size !== report.blocks.length || report.objects.some((obj) => !times.has(obj.t_s))) {
		throw new Error('An object has no unique observation block.');
	}
	return report;
}

export function seedCloud(block: Block): Point2[] {
	const fit = block.fit;
	if (fit?.status !== 'improved' || !fit.candidate) return block.cloud;
	const [dx, dy, deg] = fit.candidate;
	const angle = (-deg * Math.PI) / 180;
	const c = Math.cos(angle),
		s = Math.sin(angle);
	return block.cloud.map(([x, y]) => {
		const u = x - block.xy[0],
			v = y - block.xy[1];
		return [block.xy[0] - dx + c * u - s * v, block.xy[1] - dy + s * u + c * v];
	});
}
