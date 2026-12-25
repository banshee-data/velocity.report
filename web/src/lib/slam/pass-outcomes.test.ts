import type { Atlas } from '#lib/slam/city-coverage.js';
import { readComparisonFile, type Survey, type Assignment } from '#lib/slam/pass-comparison.js';
import { measurementTemplate, readOutcomes } from '#lib/slam/pass-outcomes.js';

function atlas(source: string, letter: string): Atlas {
	return {
		schema: 'gerardus/intersection-coverage/v1',
		review_only: true,
		audit_sha256: letter.repeat(64),
		street_tiles: {},
		nodes: {},
		lines: [],
		visits: [
			{
				source,
				visit: 1,
				node: '1',
				t_s: 1,
				approach_m: 1,
				conditional: false,
				walls: false,
				kerb: false,
				grids: [null, null]
			}
		]
	};
}
const before = atlas('start', 'c'),
	after = atlas('new', 'd');
after.visits.push({ ...after.visits[0], source: 'other' });
const links: Assignment[] = [
	{ street: 'Gough', source: 'new' },
	{ street: 'Broadway', source: 'other' }
];
const survey: Survey = {
	passes: links.map(({ street }) => ({ street, extent: 'short', ids: ['1'], metres: 10 })),
	include: false,
	goals: {}
};
const read = (file: unknown) => readOutcomes(file, before, after, survey, links);
const pair = { id: 'point', before_m: 0.4, after_m: 0.2 };
const held = { held_out_source: 'survey', pairs: [pair] };
const failed = { id: 'lost', before_m: null, after_m: null };
const mask = {
	mask_sha256: 'f'.repeat(64),
	height_datum: 'mapped-ground',
	cell_m: 0.5,
	edges_m: [-3, 0, 3, 6, 9, 12, 15],
	bands: [0, 0, 0, 25, 75, 0, 0, 0].map((m, i) => ({
		eligible_m2: m,
		before_m2: i === 3 ? 25 : 0,
		after_m2: i === 4 ? 75 : 0
	}))
};
function example() {
	const file = measurementTemplate(before, after, survey, links);
	file.passes.forEach((row, i) => {
		row.before_map_sha256 = String(i).repeat(64);
		row.after_map_sha256 = String(i + 1).repeat(64);
	});
	return file;
}

test('paired nearest-rank p95 uses centimetres and offline misses remain in the common denominator', () => {
	const file = example();
	file.passes[0].registration = {
		...held,
		pairs: Array.from({ length: 20 }, (_, i) => ({
			id: String(i),
			before_m: (20 - i) / 100,
			after_m: i / 10
		}))
	};
	file.passes[0].offline = {
		...held,
		radius_m: 0.2,
		pairs: [pair, failed, { id: 'fixed', before_m: 0, after_m: 0 }]
	};
	const result = read(file);
	expect(result.get('Gough')?.registration).toMatchObject({ before: 19, after: 180 });
	expect(result.get('Gough')?.offline?.before).toBeCloseTo(100 / 3);
	expect(result.get('Gough')?.offline?.after).toBeCloseTo(200 / 3);
	expect(result.get('Broadway')?.offline).toBeUndefined();
});

test('façade coverage weights area, distinguishes no eligible area from zero support and preserves losses', () => {
	const file = example();
	file.passes[1].facade = mask;
	const result = read(file).get('Broadway')?.facade;
	expect(result?.overall).toMatchObject({ before: 25, after: 75 });
	expect(result?.bands[0]).toBeUndefined();
	expect(result?.bands[3]).toMatchObject({ before: 100, after: 0 });
	expect(result?.bands[4]).toMatchObject({ before: 0, after: 100 });
});

test('outcomes require an unbroken chain for this exact audit, policy, extent and capture order', () => {
	const file = example();
	for (const bad of [
		null,
		{},
		{ ...file, baseline_sha256: 'stale' },
		{ ...file, followup_sha256: 'stale' },
		{ ...file, include_conditional: true },
		{ ...file, passes: [] },
		{ ...file, passes: [...file.passes].reverse() }
	])
		expect(() => read(bad)).toThrow();
	for (const change of [
		{ source: 'renamed' },
		{ extent: 'long' },
		{ before_map_sha256: '' },
		{ before_map_sha256: '3'.repeat(64) },
		{ after_map_sha256: '0'.repeat(64) }
	]) {
		const changed = example();
		Object.assign(changed.passes[1], change);
		expect(() => read(changed)).toThrow();
	}
	expect(() => read(measurementTemplate(before, after, survey, links))).toThrow(/map hashes/);
});

test('reject leakage, ambiguous pairs, missing errors, bad thresholds and impossible façade evidence', () => {
	const invalid = (change: unknown) => {
		const file = example();
		Object.assign(file.passes[0], change);
		expect(() => read(file)).toThrow();
	};
	for (const source of ['start', 'new', 'other', ' ', ' survey'])
		invalid({ registration: { ...held, held_out_source: source } });
	for (const pairs of [
		[],
		[pair, pair],
		[failed],
		[{ ...pair, id: '' }],
		[{ ...pair, after_m: NaN }],
		[{ ...pair, before_m: -1 }]
	])
		invalid({ registration: { ...held, pairs } });
	for (const radius_m of [null, -1, 0, Infinity]) invalid({ offline: { ...held, radius_m } });
	for (const field of [
		{ mask_sha256: '' },
		{ cell_m: 1 },
		{ height_datum: 'nearest-sensor' },
		{ edges_m: [0] },
		{ bands: [] },
		{ bands: Array(8).fill(mask.bands[0]) },
		...['eligible_m2', 'before_m2', 'after_m2'].flatMap((key) =>
			[-1, Infinity, '0'].map((value) => ({
				bands: Array(8).fill({ ...mask.bands[0], [key]: value })
			}))
		),
		{ bands: Array(8).fill({ ...mask.bands[0], after_m2: 1 }) },
		{ bands: Array(8).fill({ ...mask.bands[0], before_m2: 1 }) }
	])
		invalid({ facade: { ...mask, ...field } });
});
test('the same case and façade mask must agree at the shared snapshot, including unchanged maps', () => {
	const file = example();
	const [a, b] = file.passes;
	a.registration = held;
	b.registration = held;
	expect(() => read(file)).toThrow(/conflicting errors/);
	b.registration = { ...held, pairs: [{ ...pair, before_m: pair.after_m }] };
	a.facade = mask;
	b.facade = mask;
	expect(() => read(file)).toThrow(/conflicting areas/);
	b.facade = { ...mask, bands: mask.bands.map((row) => ({ ...row, before_m2: row.after_m2 })) };
	b.after_map_sha256 = b.before_map_sha256;
	expect(read(file).get('Broadway')?.registration?.after).toBe(20);
	b.offline = { ...held, radius_m: 1 };
	expect(() => read(file)).toThrow(/conflicting errors/);
	expect(() => read({ ...file, street_tiles: null })).toThrow(/match/);
});

test('a rejected replacement clears prior measurements and a valid retry restores them', async () => {
	const valid = example();
	valid.passes[0].facade = mask;
	const wrong = example();
	wrong.passes[1].before_map_sha256 = 'b'.repeat(64);
	let displayed: ReturnType<typeof read> | undefined = read(valid);
	const replace = async (text: () => Promise<string>, size = 10) => {
		const data = await readComparisonFile({ size, text }, () => (displayed = undefined));
		displayed = read(data);
	};

	for (const invalid of [
		() => replace(async () => '{'),
		() => replace(async () => JSON.stringify(wrong)),
		() =>
			replace(async () => {
				throw new Error('read failed');
			}),
		() => replace(async () => '', 32 * 1024 * 1024 + 1)
	]) {
		expect(displayed?.get('Gough')?.facade?.overall?.after).toBe(75);
		const pending = invalid();
		expect(displayed).toBeUndefined();
		await expect(pending).rejects.toThrow();
		expect(displayed).toBeUndefined();
		await replace(async () => JSON.stringify(valid));
	}
	expect(displayed?.get('Gough')?.facade?.overall?.after).toBe(75);
});
