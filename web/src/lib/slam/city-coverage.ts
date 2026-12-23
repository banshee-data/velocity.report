export type Position = [number, number];
export type Grid = {
	passed: boolean;
	held: number;
	separation: number;
	pose: [number, number, number];
};
export type Visit = {
	source: string;
	visit: number;
	node: string;
	t_s: number;
	approach_m: number;
	walls: boolean;
	kerb: boolean;
	conditional: boolean;
	grids: [Grid | null, Grid | null];
};
export type Junction = { name: string; at: Position };
export type Atlas = {
	schema: 'gerardus/intersection-coverage/v1';
	review_only: true;
	street_tiles: Record<string, string>;
	audit_sha256: string;
	nodes: Record<string, Junction>;
	lines: Position[][];
	visits: Visit[];
};

const record = (v: unknown): v is Record<string, unknown> =>
	typeof v === 'object' && v !== null && !Array.isArray(v);
const label = (v: unknown): v is string => typeof v === 'string' && !!v.trim();
const positive = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const point = (v: unknown) =>
	Array.isArray(v) &&
	v.length === 2 &&
	v.every(Number.isFinite) &&
	Math.abs(v[0]) <= 90 &&
	Math.abs(v[1]) <= 180;
const digest = (v: unknown) => typeof v === 'string' && /^[a-f0-9]{64}$/.test(v);

function grid(g: unknown): g is Grid | null {
	return (
		g === null ||
		(record(g) &&
			typeof g.passed === 'boolean' &&
			positive(g.held) &&
			g.held <= 1 &&
			positive(g.separation) &&
			Array.isArray(g.pose) &&
			g.pose.length === 3 &&
			g.pose.every(Number.isFinite))
	);
}

export function readAtlas(data: unknown): Atlas {
	if (
		!record(data) ||
		data.schema !== 'gerardus/intersection-coverage/v1' ||
		data.review_only !== true
	)
		throw new Error('Choose a Gerardus intersection coverage v1 review file.');
	const { nodes, lines, visits, street_tiles } = data;
	if (
		!digest(data.audit_sha256) ||
		!record(street_tiles) ||
		!Object.keys(street_tiles).length ||
		!Object.values(street_tiles).every(digest) ||
		!record(nodes) ||
		!Object.entries(nodes).every(
			([id, n]) => /^\d+$/.test(id) && record(n) && point(n.at) && label(n.name)
		) ||
		!Array.isArray(lines) ||
		!lines.length ||
		!lines.every((line) => Array.isArray(line) && line.length >= 2 && line.every(point))
	)
		throw new Error('Missing or invalid local street geometry or provenance.');
	if (!Array.isArray(visits) || !visits.length) throw new Error('The audit contains no visits.');
	const seen = new Set<string>();
	for (const v of visits) {
		if (
			!record(v) ||
			!label(v.node) ||
			!Object.hasOwn(nodes, v.node) ||
			!label(v.source) ||
			!positive(v.visit) ||
			!Number.isSafeInteger(v.visit) ||
			v.visit === 0 ||
			!positive(v.t_s) ||
			!positive(v.approach_m) ||
			typeof v.conditional !== 'boolean' ||
			(v.source === 'preceding' && !v.conditional) ||
			typeof v.walls !== 'boolean' ||
			typeof v.kerb !== 'boolean' ||
			(v.kerb && !v.walls) ||
			!Array.isArray(v.grids) ||
			v.grids.length !== 2 ||
			!v.grids.every(grid) ||
			(v.walls && !v.grids.every((g) => g?.passed))
		)
			throw new Error('A visit has invalid measurements or an unknown street node.');
		const key = JSON.stringify([v.source, v.visit]);
		if (seen.has(key)) throw new Error('Duplicate visit in the same source.');
		seen.add(key);
	}
	return data as Atlas;
}

export const evidence = ['Unconfirmed', 'Wall agreement', 'Kerb lead'] as const;
export function level(v: Visit) {
	return v.kerb ? 2 : v.walls ? 1 : 0;
}
export function sourceName(source: string) {
	return source === 'preceding'
		? 'Tilted departure'
		: source.replaceAll('-', ' ').replace(/^./, (c) => c.toUpperCase());
}
export type Scope = 'all' | 'wall' | 'kerb' | 'weak' | 'repeat';
export type Stop = Junction & { id: string; visits: Visit[]; rank: number };

export function byNode(atlas: Atlas, visits: Visit[]) {
	const groups = new Map<string, Stop>();
	for (const v of visits) {
		const stop: Stop = groups.get(v.node) ?? {
			...atlas.nodes[v.node],
			id: v.node,
			visits: [],
			rank: 0
		};
		stop.visits.push(v);
		stop.rank = Math.max(stop.rank, level(v));
		groups.set(v.node, stop);
	}
	return [...groups.values()].sort(
		(a, b) => b.rank - a.rank || b.visits.length - a.visits.length || a.name.localeCompare(b.name)
	);
}

export function selectVisits(visits: Visit[], source: string, conditional: boolean, scope: Scope) {
	const eligible = visits.filter(
		(v) => (!source || v.source === source) && (conditional || !v.conditional)
	);
	const frequency = new Map<string, number>();
	for (const v of eligible) frequency.set(v.node, (frequency.get(v.node) ?? 0) + 1);
	return eligible.filter((v) => {
		if (scope === 'repeat') return (frequency.get(v.node) ?? 0) > 1;
		if (scope === 'wall') return v.walls;
		if (scope === 'kerb') return v.kerb;
		if (scope === 'weak') return !v.walls;
		return true;
	});
}

// Only adjacent audit indices can be joined. A filtered visit leaves a break.
export function sequences(visits: Visit[], nodes: Atlas['nodes']) {
	const previous = new Map<string, Visit>();
	const legs: Position[][] = [];
	for (const v of [...visits].sort((a, b) => a.visit - b.visit)) {
		const last = previous.get(v.source);
		if (last && last.visit + 1 === v.visit && last.node !== v.node)
			legs.push([nodes[last.node].at, nodes[v.node].at]);
		previous.set(v.source, v);
	}
	return legs;
}
