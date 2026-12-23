import { validPosition, type Span, type Anchor } from './motion';
import type { CrossingReview } from './crossings';
import type { RouteLeg } from './routeFit';

export const sets = ['strong', 'strict', 'exploratory'] as const;
export type OutlineSet = (typeof sets)[number];
export type CrossingMode = 'base' | 'park' | OutlineSet;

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
}
export type OutlineReview = Record<OutlineSet, OutlinePick[]> & {
	recipe: string;
	search: string;
	scores: string;
	windows: number[];
	buildings: [number, number][][];
};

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
	for (const key of sets) {
		const picks = o[key];
		if (!Array.isArray(picks) || picks.length > 500) throw invalid();
		let last = -1;
		for (const p of picks) {
			if (
				!p ||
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
			last = p.ms;
		}
	}
}

export function outlinePicks(
	o: OutlineReview | undefined,
	span: Span,
	mode: CrossingMode
): (Anchor & OutlinePick)[] {
	if (!o || mode === 'base' || mode === 'park') return [];
	return o[mode]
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
export function compareChecks(review: CrossingReview, before?: RouteLeg, after?: RouteLeg) {
	const errors = (leg?: RouteLeg) =>
		new Map(leg?.residuals.filter((r) => r.pick.checkOnly).map((r) => [r.pick.ms, r.metres]));
	const base = errors(before),
		trial = errors(after);
	return review.anchors.flatMap((p) => {
		const a = base.get(p.ms),
			b = trial.get(p.ms);
		return p.checkOnly && a !== undefined && b !== undefined
			? [{ ms: p.ms, label: p.label, group: p.group, before: a, after: b, change: b - a }]
			: [];
	});
}
export type PairedCheck = ReturnType<typeof compareChecks>[number];
export function rms(values: number[]) {
	if (!values.length) return;
	return Math.sqrt(values.reduce((sum, n) => sum + n * n, 0) / values.length);
}
