import { byNode, readAtlas, selectVisits, sequences, type Visit } from '#lib/slam/city-coverage.js';

const grid = {
	passed: true,
	held: 0.63,
	separation: 1.7,
	pose: [0.03, -1.2, 10] as [number, number, number]
};
const visit: Visit = {
	node: '1',
	visit: 1,
	source: 'pilot',
	t_s: 7,
	approach_m: 4,
	grids: [grid, grid],
	conditional: false,
	walls: true,
	kerb: false
};
const extra = { ...visit, source: 'preceding', conditional: true, kerb: true };
const failed = { ...visit, visit: 2, node: '2', walls: false, grids: [null, null] as [null, null] };
const data = {
	schema: 'gerardus/intersection-coverage/v1',
	review_only: true,
	audit_sha256: 'a'.repeat(64),
	street_tiles: { 'a.json': 'b'.repeat(64) },
	nodes: { '1': { name: 'One / A', at: [37, -122] }, '2': { name: 'Two / A', at: [38, -122] } },
	lines: [
		[
			[37, -122],
			[38, -122]
		]
	],
	visits: [visit, failed, extra]
};
const atlas = readAtlas(data);

test('a node retains its failed and conditional visits, with the strongest visible check first', () => {
	const groups = byNode(atlas, atlas.visits);
	expect(groups.map((s) => [s.id, s.rank, s.visits.length])).toEqual([
		['1', 2, 2],
		['2', 0, 1]
	]);
	expect(byNode(atlas, selectVisits(atlas.visits, '', false, 'all'))[0].rank).toBe(1);
	expect(selectVisits(atlas.visits, '', false, 'kerb')).toEqual([]);
	expect(selectVisits(atlas.visits, '', true, 'wall')).toEqual([visit, extra]);
	expect(selectVisits(atlas.visits, 'pilot', true, 'weak')).toEqual([failed]);
	expect(selectVisits(atlas.visits, 'preceding', true, 'kerb')).toEqual([extra]);
});

test('revisits are counted within the selected sources and include same-source returns', () => {
	expect(selectVisits(atlas.visits, '', true, 'repeat')).toEqual([visit, extra]);
	expect(selectVisits(atlas.visits, 'pilot', true, 'repeat')).toEqual([]);
	expect(
		selectVisits([...atlas.visits, { ...visit, visit: 3 }], 'pilot', true, 'repeat')
	).toHaveLength(2);
});

test('visit order cannot bridge a missing index or a different recording', () => {
	expect(sequences([failed, extra, visit], atlas.nodes)).toEqual([
		[
			[37, -122],
			[38, -122]
		]
	]);
	expect(sequences([visit, { ...failed, visit: 3 }], atlas.nodes)).toEqual([]);
	expect(sequences([extra, failed], atlas.nodes)).toEqual([]);
});

test.each([
	null,
	{ ...data, schema: 'other' },
	{ ...data, review_only: false },
	{ ...data, audit_sha256: '' },
	{ ...data, street_tiles: {} },
	{
		...data,
		lines: [
			[
				[120, 0],
				[0, 0]
			]
		]
	},
	{ ...data, nodes: {} },
	{ ...data, visits: [] },
	{ ...data, visits: [visit, visit] }
])('rejects invalid coverage input %#', (bad) => {
	expect(() => readAtlas(bad)).toThrow();
});

test.each([
	{ node: 'toString' },
	{ visit: 0 },
	{ source: '' },
	{ grids: [] },
	{ grids: [null, null] },
	{ grids: [grid, { ...grid, held: 2 }] },
	{ approach_m: -1 },
	{ t_s: Infinity },
	{ walls: false, kerb: true },
	{ source: 'preceding', conditional: false }
])('rejects inconsistent visits %#', (changes) => {
	expect(() => readAtlas({ ...data, visits: [{ ...visit, ...changes }] })).toThrow();
});
