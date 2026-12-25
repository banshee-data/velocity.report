import { validPosition, type Span, type Anchor } from './motion';
import type { CrossingReview } from './crossings';
import type { RouteLeg } from './routeFit';

export const sets = ['strong', 'strict', 'exploratory'] as const;
export type OutlineSet = (typeof sets)[number];
export const edgeSets = ['combined', 'conservative'] as const;
type EdgeSet = (typeof edgeSets)[number] | 'inferred';
export type CrossingMode = 'base' | 'park' | OutlineSet | EdgeSet;
export function withEdges(mode: CrossingMode): mode is EdgeSet {
	return mode === 'inferred' || mode === 'combined' || mode === 'conservative';
}
export const layers = ['CURBS', 'CURBS_ALT', 'ISLANDS'] as const;
type Layer = (typeof layers)[number];
type RoadReview = Record<(typeof edgeSets)[number], OutlinePick[]> & {
	model?: { recipe: string; scores: string; windows: number; pins: OutlinePick[] };
	recipe: string;
	extraction: string;
	scores: string;
	windows: number[];
	lines: Record<Layer, [number, number][][]>;
};

export interface OutlinePick {
	leg: number;
	ms: number;
	label: string;
	lat: number;
	lon: number;
	support: number;
	separation: number;
	cross: number;
	sweeps: number;
	strictPair?: boolean;
	counts?: Partial<Record<Layer | 'MODEL', number>>;
	halfWidth?: number;
}
export type OutlineReview = Record<OutlineSet, OutlinePick[]> & {
	recipe: string;
	search: string;
	scores: string;
	windows: number[];
	buildings: [number, number][][];
	edges?: RoadReview;
};

// Road models remain explicit trials even when the export includes their pins.
export function chooseFit(o?: OutlineReview, choice?: CrossingMode, span?: Span): CrossingMode {
	if (choice === 'base' || choice === 'park') return choice;
	if (!o) return 'base';
	if (choice && (!withEdges(choice) || (choice === 'inferred' ? o.edges?.model : o.edges)))
		return choice;
	return (
		sets.find((key) => o[key].some((p) => !span || (p.ms >= span.start && p.ms <= span.end))) ??
		'base'
	);
}

export function validateOutlines(review: CrossingReview, times: Map<number, number>) {
	const o = review.outlines;
	if (o === undefined) return;
	const invalid = () => Error('Invalid outline review. Check the legs, picks and map geometry.');
	if (
		!o ||
		![o.recipe, o.search, o.scores].every(
			(h) => typeof h === 'string' && /^[a-f0-9]{64}$/.test(h)
		) ||
		!Array.isArray(o.windows) ||
		o.windows.length !== new Set(times.values()).size ||
		!o.windows.every((n) => Number.isSafeInteger(n) && n >= 0) ||
		!Array.isArray(o.buildings) ||
		o.buildings.length > 15000
	)
		throw invalid();
	let count = 0;
	for (const ring of o.buildings) {
		if (
			!Array.isArray(ring) ||
			ring.length < 3 ||
			(count += ring.length) > 200000 ||
			!ring.every((p) => Array.isArray(p) && p.length === 2 && validPosition(p[0], p[1]))
		)
			throw invalid();
	}
	const reserved = new Set(review.anchors.map((p) => p.ms));
	function validateSet(picks: OutlinePick[], road: boolean, model = false) {
		if (!Array.isArray(picks) || picks.length > 500) throw invalid();
		let last = -1;
		for (const p of picks) {
			if (
				!p ||
				(model
					? !(p.halfWidth && p.halfWidth > 0 && p.halfWidth < 50 && Number.isFinite(p.halfWidth))
					: p.halfWidth !== undefined) ||
				!Number.isSafeInteger(p.leg) ||
				times.get(p.ms) !== p.leg ||
				p.ms <= last ||
				reserved.has(p.ms) ||
				!validPosition(p.lat, p.lon) ||
				typeof p.label !== 'string' ||
				!p.label.length ||
				p.label.length > 100 ||
				!Number.isSafeInteger(p.sweeps) ||
				(p.strictPair !== undefined && typeof p.strictPair !== 'boolean') ||
				p.sweeps < 1 ||
				![p.support, p.separation, p.cross].every(Number.isFinite) ||
				p.support < 0 ||
				p.support > 1 ||
				p.cross < 0 ||
				p.cross > 1 ||
				p.separation < 1
			)
				throw invalid();
			if (road) {
				if (
					!p.counts ||
					typeof p.counts !== 'object' ||
					Array.isArray(p.counts) ||
					!Object.keys(p.counts).length ||
					Object.entries(p.counts).some(
						([k, v]) =>
							(model ? k !== 'MODEL' : !layers.includes(k as Layer)) ||
							!Number.isSafeInteger(v) ||
							v < 1
					)
				)
					throw invalid();
			} else if (p.counts !== undefined) throw invalid();
			last = p.ms;
		}
	}
	for (const key of sets) validateSet(o[key], false);
	const e = o.edges;
	if (e === undefined) return;
	if (
		!e ||
		![e.recipe, e.extraction, e.scores].every(
			(h) => typeof h === 'string' && /^[a-f0-9]{64}$/.test(h)
		) ||
		!Array.isArray(e.windows) ||
		e.windows.length !== o.windows.length ||
		!e.windows.every((n) => Number.isSafeInteger(n) && n >= 0) ||
		!e.lines
	)
		throw invalid();
	let vertices = 0;
	for (const key of layers) {
		const paths = e.lines[key];
		if (!Array.isArray(paths) || paths.length > 15000) throw invalid();
		for (const path of paths) {
			if (
				!Array.isArray(path) ||
				path.length < 2 ||
				(vertices += path.length) > 200000 ||
				!path.every((p) => Array.isArray(p) && p.length === 2 && validPosition(p[0], p[1]))
			)
				throw invalid();
		}
	}
	for (const p of o.strong) reserved.add(p.ms);
	for (const key of edgeSets) validateSet(e[key], true);
	const model = e.model;
	if (model !== undefined) {
		if (
			!model ||
			![model.recipe, model.scores].every(
				(h) => typeof h === 'string' && /^[a-f0-9]{64}$/.test(h)
			) ||
			!Number.isSafeInteger(model.windows) ||
			model.windows < 0
		)
			throw invalid();
		for (const p of e.combined) reserved.add(p.ms);
		validateSet(model.pins, true, true);
		if (model.pins.length > model.windows) throw invalid();
	}
}

export function outlinePicks(
	o: OutlineReview | undefined,
	span: Span,
	mode: CrossingMode
): (Anchor & OutlinePick)[] {
	if (!o || mode === 'base' || mode === 'park') return [];
	const selected = withEdges(mode)
		? [
				...o.strong,
				...(o.edges?.[mode === 'inferred' ? 'combined' : mode] ?? []),
				...(mode === 'inferred' ? (o.edges?.model?.pins ?? []) : [])
			].sort((a, b) => a.ms - b.ms)
		: o[mode];
	return selected
		.filter((p) => p.ms >= span.start && p.ms <= span.end)
		.map((p) => ({
			...p,
			kind: 'position',
			headingDeg: 0,
			useHeading: false,
			checkOnly: false
		}));
}

// Only the original withheld crossings enter the paired comparison. Ignore
// missing pairs, including legs that lack enough controls in a partial review.
export function compareChecks(
	review: CrossingReview,
	before?: RouteLeg,
	after?: RouteLeg,
	original?: RouteLeg,
	mappedEdges?: RouteLeg
) {
	const errors = (leg?: RouteLeg) =>
		new Map(leg?.residuals.filter((r) => r.pick.checkOnly).map((r) => [r.pick.ms, r.metres]));
	const crossings = errors(original),
		mapped = errors(mappedEdges),
		base = errors(before),
		trial = errors(after);
	return review.anchors.flatMap((p) => {
		const a = base.get(p.ms),
			b = trial.get(p.ms);
		return p.checkOnly && a !== undefined && b !== undefined
			? [
					{
						ms: p.ms,
						label: p.label,
						group: p.group,
						before: a,
						after: b,
						change: b - a,
						crossings: crossings.get(p.ms),
						mappedEdges: mapped.get(p.ms)
					}
				]
			: [];
	});
}
export type PairedCheck = ReturnType<typeof compareChecks>[number];
export function rms(values: number[]) {
	if (!values.length) return;
	return Math.sqrt(values.reduce((sum, n) => sum + n * n, 0) / values.length);
}
