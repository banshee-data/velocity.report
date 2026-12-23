import { validateOutlines, type OutlineReview } from './outlines';
import { validPosition, type Anchor, type Span } from './motion';

export type CrossingGroup = 'approach' | 'park' | 'sunset';
export type Crossing = Pick<Anchor, 'ms' | 'label' | 'lat' | 'lon'> & {
	group: CrossingGroup;
	checkOnly: boolean;
} & (
		| { source: 'turn' }
		| { source: 'opening'; sweeps: number; rays: number; left: number; offset_m: number }
	);

export interface CrossingReview {
	outlines?: OutlineReview;
	leg: number;
	recipe: string;
	park: string;
	openings: string;
	anchors: Crossing[];
	missed: Pick<Crossing, 'lat' | 'lon' | 'label'>[];
	lines: [number, number][][];
}

function place(p: CrossingReview['missed'][number]) {
	return (
		p &&
		validPosition(p.lat, p.lon) &&
		typeof p.label === 'string' &&
		p.label.length > 0 &&
		p.label.length <= 100
	);
}

// A measured time must already be a forward pose. Adding a withheld crossing
// must not even subdivide an odometry edge in the graph.
export function readCrossings(value: unknown, times: Map<number, number>): CrossingReview {
	const review = value as CrossingReview;
	const invalid = () =>
		Error('Invalid street crossing review. Check the leg, times and map geometry.');
	if (
		!review ||
		![review.recipe, review.park, review.openings].every(
			(h) => typeof h === 'string' && /^[a-f0-9]{64}$/.test(h)
		) ||
		!Array.isArray(review.anchors) ||
		!review.anchors.length ||
		review.anchors.length > 500 ||
		!Number.isSafeInteger(review.leg) ||
		review.leg < 1 ||
		!Array.isArray(review.missed) ||
		review.missed.length > 500 ||
		!review.missed.every(place) ||
		!Array.isArray(review.lines) ||
		review.lines.length > 10000
	)
		throw invalid();
	let vertices = 0;
	for (const line of review.lines) {
		if (
			!Array.isArray(line) ||
			line.length < 2 ||
			(vertices += line.length) > 100000 ||
			!line.every((q) => Array.isArray(q) && q.length === 2 && validPosition(q[0], q[1]))
		)
			throw invalid();
	}
	let last = -1;
	for (const p of review.anchors) {
		if (
			!place(p) ||
			typeof p.checkOnly !== 'boolean' ||
			times.get(p.ms) !== review.leg ||
			p.ms <= last ||
			!['approach', 'park', 'sunset'].includes(p.group) ||
			(p.source !== 'opening' && p.source !== 'turn') ||
			(p.source === 'opening' &&
				(!Number.isFinite(p.offset_m) ||
					![p.rays, p.sweeps, p.left].every((n) => Number.isSafeInteger(n) && n >= 0) ||
					p.sweeps < 1 ||
					p.rays < p.sweeps ||
					p.left > p.rays))
		)
			throw invalid();
		last = p.ms;
	}
	validateOutlines(review, times);
	return review;
}

export function crossingPicks(
	review: CrossingReview | undefined,
	span: Span,
	parkOnly = false
): Anchor[] {
	return (review?.anchors ?? [])
		.filter((p) => p.ms >= span.start && p.ms <= span.end)
		.map((p) => ({
			...p,
			kind: 'intersection',
			headingDeg: 0,
			useHeading: false,
			checkOnly: p.checkOnly || (parkOnly && p.group !== 'park')
		}));
}

export function median(values: number[]) {
	if (!values.length) return;
	const sorted = [...values].sort((a, b) => a - b);
	const mid = Math.floor(sorted.length / 2);
	return (sorted[mid] + sorted[sorted.length - 1 - mid]) / 2;
}
