import type { Atlas } from '#lib/slam/city-coverage.js';
import { sameTiles, sources, type Assignment, type Survey } from '#lib/slam/pass-comparison.js';
import type { Street } from '#lib/slam/pass-planner.js';

export const heightEdges = [-3, 0, 3, 6, 9, 12, 15];
type Pair = { id: string; before_m: number | null; after_m: number | null };
type Test = { held_out_source: string; pairs: Pair[] };
type Area = { eligible_m2: number; before_m2: number; after_m2: number };
type Measurement = Assignment & {
	extent: string;
	before_map_sha256: string;
	after_map_sha256: string;
	registration: Test | null;
	facade: {
		mask_sha256: string;
		cell_m: number;
		height_datum: string;
		edges_m: number[];
		bands: Area[];
	} | null;
	offline: (Test & { radius_m: number }) | null;
};

export function measurementTemplate(
	baseline: Atlas,
	later: Atlas,
	survey: Survey,
	links: Assignment[]
) {
	return {
		schema: 'velocity/pass-outcomes/v1',
		baseline_sha256: baseline.audit_sha256,
		street_tiles: baseline.street_tiles,
		followup_sha256: later.audit_sha256,
		include_conditional: survey.include,
		passes: links.map((link): Measurement => ({
			...link,
			extent: survey.passes.find((p) => p.street === link.street)!.extent,
			before_map_sha256: '',
			after_map_sha256: '',
			registration: null,
			facade: null,
			offline: null
		}))
	};
}

const valid = (v: unknown): v is number =>
	typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= Number.MAX_SAFE_INTEGER;
const digest = (s: unknown) => typeof s === 'string' && /^[a-f0-9]{64}$/.test(s);
const label = (s: unknown): s is string => typeof s === 'string' && !!s && s === s.trim();
const percent = (value: number, total: number) => (100 * value) / total;

function checkTest(test: Test, used: Set<string>, allowMiss: boolean) {
	if (
		!label(test?.held_out_source) ||
		used.has(test.held_out_source) ||
		!Array.isArray(test.pairs) ||
		!test.pairs.length
	)
		throw new Error('Use independent held-out samples for both maps.');
	const ids = new Set<string>();
	for (const pair of test.pairs) {
		if (
			!label(pair?.id) ||
			ids.has(pair.id) ||
			![pair.before_m, pair.after_m].every((x) => valid(x) || (allowMiss && x === null))
		)
			throw new Error('Each held-out case needs a unique ID and a valid pair of errors.');
		ids.add(pair.id);
	}
}

function registration(test: Test, used: Set<string>) {
	checkTest(test, used, false);
	const p95 = (field: 'before_m' | 'after_m') => {
		const errors = test.pairs.map((p) => p[field]!).sort((a, b) => a - b);
		return errors[Math.ceil(0.95 * errors.length) - 1] * 100;
	};
	return {
		before: p95('before_m'),
		after: p95('after_m'),
		note:
			test.pairs.length +
			(test.pairs.length === 1 ? ' held-out control · ' : ' held-out controls · ') +
			test.held_out_source
	};
}

function offline(test: NonNullable<Measurement['offline']>, used: Set<string>) {
	checkTest(test, used, true);
	if (!valid(test.radius_m) || test.radius_m === 0)
		throw new Error('Set a positive offline success radius.');
	const wins = (field: 'before_m' | 'after_m') =>
		test.pairs.filter((p) => p[field] !== null && p[field] <= test.radius_m).length;
	const a = wins('before_m'),
		b = wins('after_m'),
		n = test.pairs.length;
	return {
		before: percent(a, n),
		after: percent(b, n),
		note: a + ' → ' + b + ' of ' + n + ' within ' + test.radius_m + ' m · ' + test.held_out_source
	};
}

function area(a: Area) {
	if (!a.eligible_m2) return;
	return {
		before: percent(a.before_m2, a.eligible_m2),
		after: percent(a.after_m2, a.eligible_m2),
		note:
			a.before_m2.toFixed(2) +
			' → ' +
			a.after_m2.toFixed(2) +
			' of ' +
			a.eligible_m2.toFixed(2) +
			' m²'
	};
}

function facade(report: NonNullable<Measurement['facade']>) {
	if (
		!digest(report?.mask_sha256) ||
		report.height_datum !== 'mapped-ground' ||
		report.cell_m !== 0.5 ||
		JSON.stringify(report.edges_m) !== JSON.stringify(heightEdges) ||
		!Array.isArray(report.bands) ||
		report.bands.length !== heightEdges.length + 1
	)
		throw new Error('Use one fixed 50 cm façade mask and eight mapped-ground height bands.');
	const total = { eligible_m2: 0, before_m2: 0, after_m2: 0 };
	for (const row of report.bands) {
		if (
			!valid(row?.eligible_m2) ||
			!valid(row.before_m2) ||
			!valid(row.after_m2) ||
			row.before_m2 > row.eligible_m2 ||
			row.after_m2 > row.eligible_m2
		)
			throw new Error('Supported area must lie inside the fixed eligible area.');
		total.eligible_m2 += row.eligible_m2;
		total.before_m2 += row.before_m2;
		total.after_m2 += row.after_m2;
	}
	if (!total.eligible_m2) throw new Error('No eligible façade area. Leave this metric unmeasured.');
	return { overall: area(total), bands: report.bands.map(area) };
}

function measure(row: Measurement, used: Set<string>) {
	return {
		registration: row.registration === null ? undefined : registration(row.registration, used),
		facade: row.facade === null ? undefined : facade(row.facade),
		offline: row.offline === null ? undefined : offline(row.offline, used)
	};
}

// At a shared map snapshot the same case or mask cannot have two answers.
function checkBoundary(previous: Measurement, next: Measurement) {
	for (const key of ['registration', 'offline'] as const) {
		const a = previous[key],
			b = next[key];
		if (!a || !b || a.held_out_source !== b.held_out_source) continue;
		const errors = new Map(a.pairs.map((p) => [p.id, p.after_m]));
		if (b.pairs.some((p) => errors.has(p.id) && errors.get(p.id) !== p.before_m))
			throw new Error('A shared holdout has conflicting errors for the same map.');
	}
	const a = previous.facade,
		b = next.facade;
	if (
		a &&
		b &&
		a.mask_sha256 === b.mask_sha256 &&
		a.bands.some(
			(band, i) =>
				band.eligible_m2 !== b.bands[i].eligible_m2 || band.after_m2 !== b.bands[i].before_m2
		)
	)
		throw new Error('A shared façade mask has conflicting areas for the same map.');
}

export function readOutcomes(
	data: unknown,
	baseline: Atlas,
	later: Atlas,
	survey: Survey,
	links: Assignment[]
) {
	const expected = measurementTemplate(baseline, later, survey, links);
	const file = data as typeof expected;
	if (
		file?.schema !== expected.schema ||
		file.baseline_sha256 !== expected.baseline_sha256 ||
		!sameTiles(baseline.street_tiles, file.street_tiles) ||
		file.followup_sha256 !== expected.followup_sha256 ||
		file.include_conditional !== expected.include_conditional ||
		!Array.isArray(file.passes) ||
		!links.length ||
		file.passes.length !== links.length
	)
		throw new Error(
			'The evaluations must match both audits, the conditional policy and the assigned passes.'
		);
	const used = new Set([...sources(baseline), ...sources(later)]);
	const results = new Map<Street, ReturnType<typeof measure>>();
	// Only consecutive snapshots can describe marginal changes when captures overlap.
	const maps = new Set<string>();
	for (const [i, row] of file.passes.entries()) {
		const want = expected.passes[i];
		if (row?.street !== want.street || row.source !== want.source || row.extent !== want.extent)
			throw new Error('The evaluation pass order, extent or source differs.');
		if (i === 0) maps.add(row.before_map_sha256);
		if (
			!digest(row.before_map_sha256) ||
			!digest(row.after_map_sha256) ||
			(row.before_map_sha256 !== row.after_map_sha256 && maps.has(row.after_map_sha256)) ||
			(i > 0 && row.before_map_sha256 !== file.passes[i - 1].after_map_sha256)
		)
			throw new Error('Supply consecutive before and after map hashes in capture order.');
		maps.add(row.after_map_sha256);
		results.set(row.street, measure(row, used));
		if (i > 0) checkBoundary(file.passes[i - 1], row);
		if (row.before_map_sha256 === row.after_map_sha256) checkBoundary(row, row);
	}
	return results;
}
