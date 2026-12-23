import type { Atlas, Visit } from '#lib/slam/city-coverage.js';
import {
	planPasses,
	shorterPass,
	surveyOptions,
	type Proposal,
	type Street
} from '#lib/slam/pass-planner.js';

function visit(node: string, source = 'one', extra: Partial<Visit> = {}): Visit {
	return {
		node,
		source,
		visit: 1,
		t_s: 1,
		approach_m: 1,
		walls: false,
		kerb: false,
		conditional: false,
		grids: [null, null],
		...extra
	};
}

function audit(...visits: Visit[]): Atlas {
	return {
		schema: 'gerardus/intersection-coverage/v1',
		review_only: true,
		audit_sha256: 'a'.repeat(64),
		nodes: {
			'1': { name: 'BUCHANAN ST / LOMBARD ST', at: [37, -122] },
			'2': { name: 'LAGUNA ST / LOMBARD ST', at: [37, -121.999] }
		},
		street_tiles: { 'sample.json': 'b'.repeat(64) },
		lines: [
			[
				[37, -121.999],
				[37, -122]
			]
		],
		visits
	};
}
const pass = (street: Street, ...ids: string[]): Proposal => ({
	street,
	ids,
	metres: ids.length * 90,
	extent: street
});

test('named routes need complete, unambiguous street lines, in either direction', () => {
	const data = audit(visit('1'));
	const short = () => surveyOptions(data).find((r) => r.street === 'Lombard')!.choices[1];
	data.lines.push([
		[37, -122],
		[37, -121.999]
	]);
	expect(short().pass?.ids).toEqual(['1', '2']);
	expect(short().pass?.metres).toBeCloseTo(88);
	expect(surveyOptions(data)[0].choices[0].pass).toBeUndefined();
	data.nodes['3'] = data.nodes['1'];
	expect(short().issue).toMatch(/ambiguous/);
	delete data.nodes['3'];
	data.lines = [];
	expect(short().issue).toMatch(/connecting/);
});

test('repeated visits in one source and duplicate nodes in a pass count once', () => {
	const a = audit(visit('1'), visit('1', 'one', { visit: 2 }), visit('2'), visit('2', 'two'));
	const plan = planPasses(a, [pass('Gough', '1', '2', '1', '3')], false);
	expect(plan.baseline).toEqual({ covered: 2, repeat: 1 });
	expect(plan.after).toEqual({ covered: 3, repeat: 2 });
	expect(plan.steps[0].gains).toEqual({ second: 1, again: 1, conditional: 0, first: 1 });
});

test('conditional-only nodes remain distinct from first visits and cannot supply excluded controls', () => {
	const a = audit(
		visit('1', 'preceding', { conditional: true, kerb: true, walls: true }),
		visit('2')
	);
	const passes = [pass('Broadway', '1', '2', '3')];
	const excluded = planPasses(a, passes, false);
	expect(excluded.steps[0].gains).toEqual({ second: 1, again: 0, conditional: 1, first: 1 });
	expect(excluded.steps[0].kerbTargets).toBe(0);
	expect(excluded.steps[0].wallTargets).toBe(0);
	const included = planPasses(a, passes, true);
	expect(included.steps[0].gains.second).toBe(2);
	expect(included.steps[0].kerbTargets).toBe(1);
	expect(included.after.covered).toBe(excluded.after.covered);
});

test('re-rank the remaining passes, credit a new crossing once, never invent wall evidence', () => {
	const a = audit(visit('1'), visit('2'), visit('3'), visit('4'));
	const passes = [pass('Lombard', '4'), pass('Broadway', '3', '5'), pass('Gough', '1', '2', '5')];
	const plan = planPasses(a, passes, false);
	expect(plan.steps.map((s) => s.pass.street)).toEqual(['Gough', 'Broadway', 'Lombard']);
	expect(plan.steps.map((s) => s.gains.second)).toEqual([2, 2, 1]);
	expect(plan.solo[1].gains.second).toBe(1);
	expect(plan.steps[1].targets[1]).toMatchObject({
		prior: ['Gough'],
		sources: [],
		before: 1,
		walls: false
	});
	expect(plan.after).toEqual({ covered: 5, repeat: 5 });
	expect(a.visits).toHaveLength(4);
});

test('a shared second source cannot be claimed again by the next pass', () => {
	const a = audit(
		visit('1'),
		visit('2', 'two', { kerb: true, walls: true }),
		visit('3', 'three', { walls: true })
	);
	const plan = planPasses(a, [pass('Broadway', '1', '3'), pass('Gough', '1', '2')], false);
	expect(plan.steps[0].pass.street).toBe('Gough');
	expect(plan.steps[1].gains.second).toBe(1);
	expect(plan.steps[1].gains.again).toBe(1);
	expect(plan.after.repeat).toBe(3);
	expect(planPasses(a, [], false).after).toEqual(plan.baseline);
});

test('shorter variants preserve repeat targets and disclose lost reach', () => {
	const a = audit(visit('1'), visit('2'));
	const full = pass('Lombard', '1', '2', '3', '4');
	const short = pass('Lombard', '1', '2');
	const options = [
		{
			street: 'Lombard' as const,
			choices: [
				{ extent: 'full', pass: full },
				{ extent: 'short', pass: short }
			]
		}
	];
	const suggest = () => shorterPass(a, options, [full], false, planPasses(a, [full], false));
	expect(suggest()).toMatchObject({ street: 'Lombard', index: 1, saved: 180, fewer: 2 });
	a.visits.push(visit('3'));
	expect(suggest()).toBeUndefined();
});
