import type { Atlas, Visit } from '#lib/slam/city-coverage.js';
import { surveyOptions } from '#lib/slam/pass-planner.js';
import {
	comparePasses,
	readFollowUp,
	restoreSurvey,
	saveSurvey,
	type Survey
} from '#lib/slam/pass-comparison.js';

function visit(source: string, node: string, visit = 1, conditional = false): Visit {
	return {
		source,
		visit,
		node,
		conditional,
		grids: [null, null],
		t_s: 1,
		approach_m: 1,
		walls: false,
		kerb: false
	};
}
const atlas: Atlas = {
	schema: 'gerardus/intersection-coverage/v1',
	review_only: true,
	audit_sha256: 'a'.repeat(64),
	street_tiles: { a: 'b'.repeat(64) },
	nodes: {
		'1': { name: 'BUCHANAN ST / LOMBARD ST', at: [37, -122] },
		'2': { name: 'LAGUNA ST / LOMBARD ST', at: [37, -121.999] },
		'3': { name: 'Other', at: [37, -121.998] }
	},
	lines: [
		[
			[37, -122],
			[37, -121.999]
		]
	],
	visits: [visit('start', '1')]
};
const short = surveyOptions(atlas)[2].choices[1].pass!;
const survey: Survey = { passes: [short], include: false, goals: { coverage_pp: 10 } };
const later = {
	...atlas,
	audit_sha256: 'c'.repeat(64),
	visits: [
		...atlas.visits,
		visit('new', '1'),
		visit('new', '1', 2),
		visit('new', '2', 3, true),
		visit('new', '3', 4),
		visit('next', '2')
	]
};
const link = { source: 'new', street: 'Lombard' } as const;
const second = { source: 'next', street: 'Gough' } as const;

test('saved plans round-trip only for the same audit, cache and computed forecast', () => {
	const saved = saveSurvey(atlas, survey);
	expect(restoreSurvey(atlas, JSON.parse(JSON.stringify(saved)))).toEqual(survey);
	for (const bad of [
		null,
		{},
		{ ...saved, plan: [] },
		{ ...saved, street_tiles: null },
		{ ...saved, street_tiles: { a: 'f'.repeat(64) } },
		{ ...saved, include_conditional: 1 },
		{ ...saved, plan: [null] },
		{ ...saved, plan: [...saved.plan, ...saved.plan] }
	])
		expect(() => restoreSurvey(atlas, bad)).toThrow();
	expect(() => restoreSurvey(later, saved)).toThrow(/baseline/);
	for (const goals of [
		null,
		[],
		{ reduction_cm: -1 },
		{ foo: 1 },
		{ coverage_pp: 101 },
		{ localisation_pp: '10' }
	])
		expect(() => restoreSurvey(atlas, { ...saved, goals })).toThrow(/targets/);
	expect(() => restoreSurvey({ ...atlas, visits: [] }, saved)).toThrow(/gains/);
});

test('single and cumulative follow-ups require the same streets and a fresh source', () => {
	expect(readFollowUp(atlas, later).fresh).toEqual(['new', 'next']);
	expect(readFollowUp(atlas, { ...later, visits: [visit('next', '2')] }).fresh).toEqual(['next']);
	expect(() => readFollowUp(atlas, atlas)).toThrow(/new source/);
	expect(() => readFollowUp(atlas, { ...later, visits: atlas.visits })).toThrow(/new source/);
	expect(() => readFollowUp(atlas, { ...later, street_tiles: { b: 'b'.repeat(64) } })).toThrow(
		/cache/
	);
	expect(() =>
		readFollowUp(atlas, { ...later, nodes: { ...atlas.nodes, '1': atlas.nodes['2'] } })
	).toThrow(/cache/);
	expect(() =>
		readFollowUp(atlas, {
			...later,
			nodes: { ...atlas.nodes, '1': { ...atlas.nodes['1'], at: [38, -122] } }
		})
	).toThrow(/cache/);
});

test('unassigned passes differ from missed crossings, and replay removes its own source', () => {
	expect(comparePasses(atlas, survey, undefined, []).steps[0].observed).toBeUndefined();
	const replay = comparePasses(later, survey, undefined, [link], 'new');
	expect(replay.plan.baseline).toEqual({ covered: 2, repeat: 0 });
	expect(replay.after).toEqual({ covered: 2, repeat: 1 });
	expect(replay.steps[0].observed).toMatchObject({
		order: 1,
		outside: 1,
		excluded: 1,
		hit: new Set(['1'])
	});
	const miss = comparePasses(atlas, survey, { ...later, visits: [visit('new', '3')] }, [link]);
	expect(miss.steps[0].observed?.hit.size).toBe(0);
	expect(miss.after).toEqual(miss.plan.baseline);
	expect(later.visits).toHaveLength(6);
});

test('only reached crossings contribute to later pairs, in actual capture order', () => {
	const both: Survey = { ...survey, passes: [short, { ...short, street: 'Gough', ids: ['2'] }] };
	const partial = comparePasses(atlas, both, later, [link, second]);
	expect(partial.plan.after.repeat).toBe(2);
	expect(partial.after.repeat).toBe(1);
	expect(partial.steps[1].observed?.actual.gains.first).toBe(1);
	const full = comparePasses(atlas, { ...both, include: true }, later, [second, link]);
	expect(full.steps[0].observed?.order).toBe(2);
	expect(full.steps[0].observed?.actual.gains.second).toBe(2);
	expect(full.steps[1].observed?.actual.gains.second).toBe(0);
	expect(full.after.repeat).toBe(2);
	for (const invalid of [
		[link, link],
		[link, { ...link, source: 'next' }],
		[link, { ...second, source: 'new' }],
		[{ ...link, source: 'start' }],
		[{ ...link, source: 'missing' }]
	])
		expect(() => comparePasses(atlas, both, later, invalid)).toThrow(/one planned pass/);
	expect(() => comparePasses(atlas, survey, later, [second])).toThrow();
});
test('padding a reused source cannot generate a fresh ID', () => {
	expect(() => readFollowUp(atlas, { ...later, visits: [visit('start ', '1')] })).toThrow(/spaces/);
});
