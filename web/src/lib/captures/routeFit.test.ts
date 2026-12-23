import { crossingPicks, median } from './crossings';
import { compareChecks, outlinePicks, rms } from './outlines';
import { fromLocal } from '#lib/align/pose.js';
import type { CaptureSession } from '#lib/types/captures.js';
import { type Anchor, segment, readDraft, serialise } from './motion';
import { levelPreview, geographic, interpolate, readOdometry, reviewRoute } from './routeFit';

const session = {
	session_id: 'test',
	start_ns: 1_800_000_000_000_000_000,
	end_ns: 1_800_000_015_000_000_000,
	size_bytes: 300,
	file_count: 1
} as CaptureSession;
const span = segment(session);
const origin = { lat: 37.8, lon: -122.44 };
function mark(ms: number, east: number, north = 0, opts: Partial<Anchor> = {}): Anchor {
	return {
		ms,
		...fromLocal(origin, { east, north }),
		kind: 'intersection',
		label: '',
		headingDeg: 0,
		...opts
	};
}
// Both legs move at 10 m/s with different arbitrary reverse origins.
const source = {
	format: 'motion-odometry-v1',
	start_ns: String(session.start_ns),
	end_ns: String(session.end_ns),
	size_bytes: 300,
	normal: [0, 0, 1],
	captures: { test: 'a'.repeat(64) },
	accepted: 140,
	voxel_m: 0.85,
	setting: 'walls-30',
	legs: [0, 8000].map((offset) => ({
		samples: Array.from({ length: 70 }, (_, i) => [
			offset + 100 * (i + 1),
			i + 1,
			0,
			0,
			offset + i * 100,
			i + 75,
			-4,
			0
		])
	}))
};
const odo = readOdometry(source, session);
const run = (points: Anchor[]) => reviewRoute(odo, span, points, []);
describe('motion pose graph', () => {
	it('keeps local tracks separate and leaves a time in a reset unmatched', () => {
		const a = mark(7150, 5);
		const { legs, unmatched } = run([mark(0, 0), a, mark(15000, 200)]);
		expect(legs).toHaveLength(2);
		expect(unmatched).toEqual([a]);
		expect(legs.every((l) => !l.fit)).toBe(true);
		expect(legs[0].marks[0].index).toBe(0);
		expect(legs[0].drift[0].disagreement).toBeCloseTo(0);
		expect(legs[0].drift[0].miss).toBeUndefined();
		expect(legs[1].marks[0].index).toBe(69);
	});
	it('uses explicit +Y bearings clockwise from north and never infers a heading from a single pin', () => {
		const [l] = run([mark(100, 0, 0, { useHeading: true, headingDeg: 90 })]).legs;
		expect(l.fit!.fitted[10].y).toBeCloseTo(-10);
		expect(geographic(l.fit!.origin, l.fit!.fitted[10]).headingDeg).toBeCloseTo(90);
		expect(run([mark(100, 0), mark(500, 2)]).legs[0].fit).toBeUndefined();
	});
	it('uses an interpolated node, fits rotation and does not leak withheld positions into the fit', () => {
		const ends = [mark(100, 0), mark(6100, 0, 60)];
		const check = mark(3250, 3, 31.5, { checkOnly: true, useHeading: true, headingDeg: 270 });
		const [l] = run([...ends, check]).legs;
		expect(l.fit!.fitted[l.marks[1].index].y).toBeCloseTo(31.5, 5);
		expect(l.residuals[1].metres).toBeCloseTo(3);
		expect(l.drift[0].miss).toBeCloseTo(3);
		expect(l.drift[0].percent).toBeCloseTo(300 / 31.5);
		expect(l.drift[1].check).toBe(true);
		const other = run([...ends, { ...check, lat: 38 }]).legs[0];
		expect(other.fit!.fitted).toEqual(l.fit!.fitted);
		expect(interpolate(l.path, 400).x).toBeCloseTo(4);
	});
	it('keeps the raw mismatch visible after soft constraints correct the trajectory', () => {
		const [leg] = run([mark(100, 0, 0, { useHeading: true }), mark(6100, 65)]).legs;
		expect(leg.drift[0].miss).toBeCloseTo(5);
		expect(leg.residuals[1].metres).toBeGreaterThan(0);
		expect(leg.residuals[1].metres).toBeLessThan(2.5);
		expect(leg.fit!.fitted[60].x - leg.fit!.fitted[0].x).toBeGreaterThan(60);
		expect(leg.fit!.raw[60].x).toBeCloseTo(60);
	});
	it('recalculates only the chosen range and preserves switches in the JSON draft', () => {
		const marks = [mark(1250, 2, 0, { useHeading: true }), mark(4600, 36, 0, { checkOnly: true })];
		expect(readDraft(serialise(session, span, marks), session, span)).toEqual(marks);
		const result = reviewRoute(
			odo,
			{ start: 1200, end: 2900 },
			[marks[0]],
			[{ start: 1300, end: 2800 }]
		);
		expect(result.legs).toHaveLength(1);
		expect(result.legs[0].drift[0].to).toBe('Stop 1?');
		expect(result.legs[0].path[0].ms).toBe(1200);
		expect(result.legs[0].path.at(-1)?.ms).toBe(2900);
	});
	it('refuses changed clocks, wrong lengths, misordered rows, hidden gaps and duplicate end picks', () => {
		for (const mutation of [
			{ start_ns: '1' },
			{ size_bytes: 10 },
			{ accepted: 12 },
			{ legs: [] },
			{ legs: [{ samples: [[0]] }] }
		]) {
			expect(() => readOdometry({ ...source, ...mutation }, session)).toThrow();
		}
		const broken = JSON.parse(JSON.stringify(source));
		broken.legs[0].samples[2][0] = 666;
		expect(() => readOdometry(broken, session)).toThrow();
		expect(() => run([mark(0, 2), mark(50, 4)])).toThrow('same end sweep');
	});
});

it('levels the angled map projection while preserving the original sensor points', () => {
	const scan = { xyz: [0, 0.6, 0.8, 0, 0.8, -0.6], packets: 1, returns: 2 };
	const level = levelPreview(scan, [0, 0.6, 0.8]);
	expect(level.xyz[1]).toBeCloseTo(0);
	expect(level.xyz[2]).toBeCloseTo(1);
	expect(level.xyz[4]).toBeCloseTo(1);
	expect(level.xyz[5]).toBeCloseTo(0);
	expect(scan.xyz[1]).toBe(0.6);
});

describe('Gerardus station overlay', () => {
	const station = (ms: number, site: string, east: number, checkOnly = false) => ({
		...mark(ms, east, 0, { label: site, kind: 'intersection' }),
		site,
		state: 4,
		record: 'r',
		support: 0.7,
		leg: 1,
		checkOnly,
		useHeading: !checkOnly
	});
	const arm = {
		recipe: 'stations',
		sha256: 'c'.repeat(64),
		sweeps: 40,
		checked: 5,
		repeated: 3,
		rejected: [{ ms: 200, label: 'not placed', reason: 'Competing poses', support: 0.44 }]
	};
	const first = station(100, 'first', 0);
	const middle = station(3100, 'middle', 35, true);
	const last = station(6100, 'last', 60);
	const parse = (anchors: unknown[], arms: unknown[] = [arm]) =>
		readOdometry(
			{ ...source, station_review: { references: 6, sites: 3, arms, anchors } },
			session
		);
	it('keeps checked locations and rejected proposals out of the fit', () => {
		const data = parse([first, middle, last]);
		const solve = (d: typeof data) => reviewRoute(d, span, d.stations!.anchors, []).legs[0];
		const leg = solve(data);
		expect(leg.marks).toHaveLength(3);
		expect(leg.residuals[1].metres).toBeCloseTo(5);
		expect(leg.fit!.fitted).toEqual(
			solve(parse([first, { ...middle, lat: 50 }, last])).fit!.fitted
		);
		expect(solve(parse([])).fit).toBeUndefined();
		expect(odo.stations).toBeUndefined();
	});
	it('rejects duplicate sites, unplaced stations and observations outside the stated leg', () => {
		for (const update of [
			{ site: 'first' },
			{ state: 0 },
			{ ms: 7150 },
			{ ms: 100 },
			{ leg: 2 },
			{ useHeading: true },
			{ support: 1.1 },
			{ lat: Infinity }
		]) {
			expect(() => parse([first, { ...middle, ...update }])).toThrow('station review');
		}
		expect(() => parse([], [{ ...arm, rejected: [{ ...arm.rejected[0], ms: 7777 }] }])).toThrow(
			'station review'
		);
		expect(() => parse([], [])).toThrow('station review');
	});
});

describe('street crossing review', () => {
	const turn = (ms: number, east: number) => ({
		...mark(ms, east),
		group: 'park',
		source: 'turn',
		label: 'Turn ' + ms,
		checkOnly: false
	});
	const opening = {
		...turn(3100, 35),
		group: 'sunset',
		source: 'opening',
		sweeps: 20,
		rays: 1200,
		left: 620,
		offset_m: -10,
		checkOnly: true
	};
	const map = {
		leg: 1,
		recipe: 'a'.repeat(64),
		park: 'b'.repeat(64),
		openings: 'c'.repeat(64),
		anchors: [turn(100, 0), opening, turn(6100, 60)],
		lines: [
			[
				[37, -122],
				[37, -122.001]
			]
		],
		missed: [{ ...origin, label: 'Map only' }]
	};
	const parse = (fields: object = {}) =>
		readOdometry({ ...source, crossing_review: { ...map, ...fields } }, session).crossings;
	const wall = {
		...mark(2100, 24),
		leg: 1,
		label: 'Wall',
		sweeps: 20,
		support: 0.6,
		separation: 1.4,
		cross: 0.2
	};
	const outlines = {
		recipe: 'a'.repeat(64),
		search: 'b'.repeat(64),
		scores: 'c'.repeat(64),
		windows: [2, 3],
		buildings: [],
		strong: [wall],
		strict: [],
		exploratory: []
	};
	const kerb = { ...wall, ms: 4100, counts: { CURBS: 10, ISLANDS: 3 } };
	const inferred = { ...wall, ms: 5100, counts: { MODEL: 52 }, halfWidth: 7 };
	const model = { recipe: outlines.recipe, scores: outlines.scores, windows: 4, pins: [inferred] };
	const edges = {
		recipe: outlines.recipe,
		extraction: outlines.search,
		scores: outlines.scores,
		windows: [7, 1],
		lines: { CURBS: map.lines, CURBS_ALT: [], ISLANDS: [] },
		combined: [kerb],
		conservative: [],
		model
	};
	it('keeps inferred widths separate from mapped road edges and pairs four held-out residuals', () => {
		const review = parse({ outlines: { ...outlines, edges } })!;
		const controls = crossingPicks(review, span);
		const legs = (['base', 'strong', 'combined', 'conservative', 'inferred'] as const).map(
			(mode) => {
				const pins = outlinePicks(review.outlines, span, mode);
				const picks = [...controls, ...pins].sort((a, b) => a.ms - b.ms);
				const leg = run(picks).legs[0];
				expect(run(picks.filter((p) => !p.checkOnly)).legs[0].fit!.fitted).toEqual(leg.fit!.fitted);
				return leg;
			}
		);
		const [base, strong, combined, strict, trial] = legs;
		expect(strong.fit!.fitted).toEqual(strict.fit!.fitted);
		expect(outlinePicks(review.outlines, span, 'inferred').map((p) => p.ms)).toEqual([
			2100, 4100, 5100
		]);
		expect(outlinePicks(review.outlines, span, 'combined').map((p) => p.ms)).toEqual([2100, 4100]);
		const [pair] = compareChecks(review, strong, trial, base, combined);
		expect(pair.ms).toBe(opening.ms);
		expect(pair.crossings).toBeCloseTo(5);
		expect(pair.mappedEdges).toBeCloseTo(compareChecks(review, strong, combined)[0].after);
		expect(pair.after).not.toEqual(pair.mappedEdges);
	});
	it('rejects ambiguous layers, bad geometry, repeated controls and check reuse', () => {
		for (const invalid of [
			{ windows: [1] },
			{ lines: { ...edges.lines, ISLANDS: [[[70, 150]]] } },
			{
				lines: {
					...edges.lines,
					CURBS_ALT: [
						[
							[70, 150],
							[40, 300]
						]
					]
				}
			},
			{ recipe: 'test' },
			{ combined: [{ ...kerb, ms: opening.ms }] },
			{ combined: [{ ...kerb, ms: wall.ms }] },
			{ combined: [{ ...kerb, counts: { MODEL: 1 } }] },
			{ combined: [{ ...kerb, counts: { CURBS: 0 } }] },
			{ model: { ...model, windows: 0 } },
			{ model: { ...model, recipe: 'bad' } },
			...[{ ms: kerb.ms }, { halfWidth: 0 }, { counts: { CURBS: 3 } }].map((change) => ({
				model: { ...model, pins: [{ ...inferred, ...change }] }
			}))
		])
			expect(() => parse({ outlines: { ...outlines, edges: { ...edges, ...invalid } } })).toThrow(
				'outline review'
			);
	});
	it('adds only position constraints and pairs the same withheld crossings in both fits', () => {
		const review = parse({ outlines })!;
		const controls = crossingPicks(review, span);
		const extra = outlinePicks(review.outlines, span, 'strong');
		expect(extra[0]).toMatchObject({ kind: 'position', checkOnly: false, useHeading: false });
		const before = run(controls).legs[0];
		const marks = [...controls, ...extra].sort((a, b) => a.ms - b.ms);
		const after = run(marks).legs[0];
		expect(run(marks.filter((p) => !p.checkOnly)).legs[0].fit!.fitted).toEqual(after.fit!.fitted);
		const pairs = compareChecks(review, before, after);
		expect(pairs).toHaveLength(1);
		expect(pairs[0].ms).toBe(opening.ms);
		expect(pairs[0].before).toBeCloseTo(5);
		expect(pairs[0].change).toBeLessThan(0);
		expect(pairs[0].after).toBeCloseTo(pairs[0].before + pairs[0].change);
		expect(rms([3, 4])).toBeCloseTo(Math.sqrt(12.5));
	});
	it('omits unpaired crossings, clipped anchors and disabled sets', () => {
		const review = parse({ outlines })!;
		const leg = run(crossingPicks(review, span)).legs[0];
		expect(compareChecks(review, leg)).toEqual([]);
		expect(compareChecks(review, undefined, leg)).toEqual([]);
		expect(rms([])).toBeUndefined();
		expect(outlinePicks(review.outlines, { start: 2200, end: 3000 }, 'strong')).toEqual([]);
		expect(outlinePicks(undefined, span, 'strong')).toEqual([]);
		for (const mode of ['strict', 'park', 'base'] as const)
			expect(outlinePicks(review.outlines, span, mode)).toEqual([]);
	});
	it('rejects outline times at crossings, gaps, repeats, incorrect legs and malformed geometry', () => {
		for (const changed of [
			{ ms: 3100 },
			{ ms: 100 },
			{ ms: 7200 },
			{ leg: 2 },
			{ lon: 200 },
			{ cross: NaN },
			{ support: 1.1 },
			{ separation: 0.5 },
			{ strictPair: 'false' }
		])
			expect(() => parse({ outlines: { ...outlines, strong: [{ ...wall, ...changed }] } })).toThrow(
				'outline review'
			);
		for (const change of [
			{ windows: [3] },
			{ scores: '' },
			{
				buildings: [
					[
						[37, -122],
						[38, -121],
						[40, 190]
					]
				]
			},
			{ strict: [wall, wall] }
		])
			expect(() => parse({ outlines: { ...outlines, ...change } })).toThrow('outline review');
	});
	it('measures held-out drift without moving the trajectory or creating an edge', () => {
		const review = parse();
		const controls = crossingPicks(review, span);
		const leg = run(controls).legs[0];
		expect(leg.marks).toHaveLength(3);
		expect(leg.residuals[1].metres).toBeCloseTo(5);
		expect(leg.fit!.fitted).toEqual(run(controls.filter((p) => !p.checkOnly)).legs[0].fit!.fitted);
		expect(leg.fit!.fitted).toEqual(
			run(controls.map((p) => (p.checkOnly ? { ...p, lat: 40 } : p))).legs[0].fit!.fitted
		);
		expect(crossingPicks(review, { start: 200, end: 5000 })).toEqual([controls[1]]);
		expect(crossingPicks(odo.crossings, span)).toEqual([]);
	});
	it('can use just the park while preserving the original reserved set', () => {
		const review = parse({
			anchors: [...map.anchors, { ...opening, ms: 6400, checkOnly: false, useHeading: true }]
		});
		const park = crossingPicks(review, span, true);
		expect(park.map((p) => p.checkOnly)).toEqual([false, true, false, true]);
		expect(crossingPicks(review, span).map((p) => p.checkOnly)).toEqual([
			false,
			true,
			false,
			false
		]);
		expect(park.some((p) => p.useHeading)).toBe(false);
		expect(median([12, 3, 5, 1])).toBe(4);
		expect(median([9, 3, 5])).toBe(5);
		expect(median([])).toBeUndefined();
	});
	it('rejects unknown roles, repeated times, gaps and unsafe overlay geometry', () => {
		for (const change of [
			{ ms: 105 },
			{ ms: 7100 },
			{ ms: 8500 },
			{ ms: 100 },
			{ checkOnly: undefined },
			{ sweeps: 0 },
			{ left: 1300 },
			{ source: 'other' },
			{ group: 'ghost' },
			{ lon: 190 }
		]) {
			expect(() => parse({ anchors: [map.anchors[0], { ...opening, ...change }] })).toThrow(
				'crossing review'
			);
		}
		for (const fields of [
			{ leg: 2 },
			{
				lines: [
					[
						[34, -122],
						[34, Infinity]
					]
				]
			},
			{ missed: [null] },
			{ anchors: [] },
			{ recipe: 'x' }
		]) {
			expect(() => parse(fields)).toThrow('crossing review');
		}
	});
});
