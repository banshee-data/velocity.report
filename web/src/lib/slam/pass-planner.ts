import type { Atlas, Position } from './city-coverage.js';

// Cross streets are ordered along each survey strip. These are proposed extents,
// not turn instructions. The review file does not contain traffic restrictions.
export const corridors = [
	{
		street: 'Gough',
		name: 'GOUGH ST',
		crosses:
			'LOMBARD ST|GREENWICH ST|FILBERT ST|UNION ST|GREEN ST|VALLEJO ST|BROADWAY|PACIFIC AVE|JACKSON ST|WASHINGTON ST|CLAY ST|SACRAMENTO ST|CALIFORNIA ST|PINE ST|AUSTIN ST|BUSH ST|FERN ST|SUTTER ST|POST ST|GEARY BLVD|ELLIS ST|EDDY ST',
		options: [
			['BROADWAY', 'EDDY ST'],
			['CALIFORNIA ST', 'EDDY ST'],
			['LOMBARD ST', 'EDDY ST']
		]
	},
	{
		street: 'Broadway',
		name: 'BROADWAY',
		crosses:
			'PIERCE ST|STEINER ST|FILLMORE ST|WEBSTER ST|BUCHANAN ST|LAGUNA ST|OCTAVIA ST|GOUGH ST|FRANKLIN ST|VAN NESS AVE',
		options: [
			['STEINER ST', 'FRANKLIN ST'],
			['STEINER ST', 'GOUGH ST'],
			['PIERCE ST', 'VAN NESS AVE']
		]
	},
	{
		street: 'Lombard',
		name: 'LOMBARD ST',
		crosses:
			'DIVISADERO ST|SCOTT ST|PIERCE ST|STEINER ST|FILLMORE ST|WEBSTER ST|BUCHANAN ST|LAGUNA ST|OCTAVIA ST|GOUGH ST|FRANKLIN ST|VAN NESS AVE',
		options: [
			['BUCHANAN ST', 'VAN NESS AVE'],
			['BUCHANAN ST', 'LAGUNA ST'],
			['DIVISADERO ST', 'VAN NESS AVE']
		]
	}
] as const;
type Corridor = (typeof corridors)[number];
export type Street = Corridor['street'];
export type Proposal = { street: Street; extent: string; ids: string[]; metres: number };
export type Option = { extent: string; pass?: Proposal; issue?: string };
export type Gain = 'second' | 'again' | 'conditional' | 'first';
export const categories = {
	second: { label: 'Second source', color: '#5eead4' },
	again: { label: 'Already 2+', color: '#9bb6d0' },
	conditional: { label: 'Conditional only', color: '#dfacfc' },
	first: { label: 'First visit', color: '#ffbf55' }
};
export type Target = {
	id: string;
	gain: Gain;
	before: number;
	sources: string[];
	walls: boolean;
	kerb: boolean;
	prior: Street[];
};
export type Projection = {
	pass: Proposal;
	targets: Target[];
	gains: Record<Gain, number>;
	wallTargets: number;
	kerbTargets: number;
};
type History = { sources: Set<string>; walls: boolean; kerb: boolean; prior: Street[] };
type HistoryMap = Map<string, History>;
const empty = (): History => ({ sources: new Set(), walls: false, kerb: false, prior: [] });

function metres(a: Position, b: Position) {
	// Local tangent approximation near San Francisco, sufficient for planning.
	return Math.hypot((a[0] - b[0]) * 111000, (a[1] - b[1]) * 88000);
}

export function surveyOptions(atlas: Atlas) {
	const junctions = Object.entries(atlas.nodes).map(([id, n]) => ({
		id,
		names: n.name.split(' / ')
	}));
	// The crossing and centreline datasets are separately rounded. Reject gaps
	// and ambiguous nodes. Parallel carriageways still give just one opportunity.
	const adjacent = new Map<string, boolean>();
	function connected(a: string, b: string) {
		const key = a + '/' + b;
		if (!adjacent.has(key)) {
			const x = atlas.nodes[a].at,
				y = atlas.nodes[b].at;
			adjacent.set(
				key,
				atlas.lines.some((line) => {
					const p = line[0],
						q = line[line.length - 1];
					return (
						(metres(p, x) <= 1 && metres(q, y) <= 1) || (metres(p, y) <= 1 && metres(q, x) <= 1)
					);
				})
			);
		}
		return adjacent.get(key);
	}
	return corridors.map(({ street, name, crosses, options }) => {
		const order = crosses.split('|');
		const along = junctions.filter((n) => n.names.includes(name));
		const choices = options.map(([start, end]): Option => {
			const extent = start + ' – ' + end;
			const ids: string[] = [];
			let length = 0;
			for (const cross of order.slice(order.indexOf(start), order.indexOf(end) + 1)) {
				const matches = along.filter((n) => n.names.includes(cross));
				if (matches.length !== 1 || ids.includes(matches[0].id))
					return { extent, issue: 'Missing or ambiguous crossing at ' + cross };
				const id = matches[0].id;
				const last = ids.at(-1);
				if (last) {
					if (!connected(last, id))
						return { extent, issue: 'No connecting street line at ' + cross };
					length += metres(atlas.nodes[last].at, atlas.nodes[id].at);
				}
				ids.push(id);
			}
			return { extent, pass: { street, extent, ids, metres: length } };
		});
		return { street, choices };
	});
}

function count(map: HistoryMap) {
	let covered = 0,
		repeat = 0;
	for (const h of map.values()) {
		const n = h.sources.size + h.prior.length;
		if (n > 0) covered++;
		if (n >= 2) repeat++;
	}
	return { covered, repeat };
}

function project(map: HistoryMap, pass: Proposal): Projection {
	const gains = { second: 0, again: 0, conditional: 0, first: 0 };
	const targets = [...new Set(pass.ids)].map((id): Target => {
		const h = map.get(id) ?? empty();
		const before = h.sources.size + h.prior.length;
		const gain: Gain =
			before > 1 ? 'again' : before === 1 ? 'second' : map.has(id) ? 'conditional' : 'first';
		gains[gain]++;
		return {
			id,
			gain,
			before,
			sources: [...h.sources],
			prior: [...h.prior],
			walls: h.walls,
			kerb: h.kerb
		};
	});
	return {
		pass,
		targets,
		gains,
		wallTargets: targets.filter((t) => t.walls).length,
		kerbTargets: targets.filter((t) => t.kerb).length
	};
}

export function planPasses(atlas: Atlas, passes: Proposal[], includeConditional: boolean) {
	const map: HistoryMap = new Map();
	for (const v of atlas.visits) {
		const h = map.get(v.node) ?? empty();
		map.set(v.node, h);
		if (v.conditional && !includeConditional) continue;
		h.sources.add(v.source);
		h.walls ||= v.walls;
		h.kerb ||= v.kerb;
	}
	const baseline = count(map);
	const solo = passes.map((pass) => project(map, pass));
	const remaining = [...passes];
	const steps: Projection[] = [];
	// Re-rank after each pass. One shared crossing can cross the second-source
	// threshold only once. Projections never create wall or kerb evidence.
	while (remaining.length) {
		const next = remaining
			.map((pass) => project(map, pass))
			.sort(
				(a, b) =>
					b.gains.second - a.gains.second ||
					b.kerbTargets - a.kerbTargets ||
					b.wallTargets - a.wallTargets ||
					a.pass.metres - b.pass.metres
			)[0];
		steps.push(next);
		remaining.splice(remaining.indexOf(next.pass), 1);
		for (const { id } of next.targets) {
			const h = map.get(id) ?? empty();
			h.prior.push(next.pass.street);
			map.set(id, h);
		}
	}
	return { baseline, after: count(map), solo, steps };
}

// Try one shorter extent at a time. Each candidate is a strict subset, so it
// cannot exchange a lost two-source crossing for a different one.
export function shorterPass(
	atlas: Atlas,
	routes: ReturnType<typeof surveyOptions>,
	passes: Proposal[],
	include: boolean,
	current: ReturnType<typeof planPasses>
) {
	const alternatives = passes.flatMap((pass) => {
		const options = routes.find((r) => r.street === pass.street)?.choices ?? [];
		return options.flatMap(({ pass: option }, index) => {
			if (
				!option ||
				option.metres >= pass.metres ||
				!option.ids.every((id) => pass.ids.includes(id))
			)
				return [];
			const revised = passes.map((p) => (p === pass ? option : p));
			const { after } = planPasses(atlas, revised, include);
			if (after.repeat !== current.after.repeat) return [];
			return [
				{
					street: pass.street,
					extent: option.extent,
					index,
					saved: pass.metres - option.metres,
					fewer: current.after.covered - after.covered
				}
			];
		});
	});
	return alternatives.sort((a, b) => b.saved - a.saved)[0];
}
