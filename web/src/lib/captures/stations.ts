import { validPosition, type Anchor, type Span } from './motion';

interface Lead {
	ms: number;
	label: string;
	support: number;
	reason: string;
}
interface Arm {
	recipe: string;
	sha256: string;
	sweeps: number;
	checked: number;
	repeated: number;
	rejected: Lead[];
}
export interface Station extends Anchor {
	site: string;
	state: 4 | 5;
	record: string;
	support: number;
	leg: number;
	checkOnly: boolean;
	useHeading: boolean;
}
export interface StationReview {
	sites: number;
	references: number;
	arms: Arm[];
	anchors: Station[];
}

const count = (n: number) => Number.isSafeInteger(n) && n >= 0;
const fraction = (n: number) => Number.isFinite(n) && n >= 0 && n <= 1;
const name = (s: string) => typeof s === 'string' && s.length > 0 && s.length <= 100;

// Only the repeated, placed observations enter the pose graph. Rejected
// proposals have no map coordinates and are useful solely for seeking.
export function readStations(value: unknown, times: Map<number, number>): StationReview {
	const review = value as StationReview;
	const invalid = () => Error('Invalid Gerardus station review. Check the source and holdouts.');
	if (
		!review ||
		!count(review.sites) ||
		review.sites < 1 ||
		!count(review.references) ||
		review.references < review.sites ||
		!Array.isArray(review.arms) ||
		!review.arms.length ||
		!Array.isArray(review.anchors) ||
		review.anchors.length > review.sites
	)
		throw invalid();
	for (const arm of review.arms) {
		if (
			!arm ||
			!name(arm.recipe) ||
			!/^[a-f0-9]{64}$/.test(arm.sha256) ||
			!count(arm.sweeps) ||
			arm.sweeps > times.size ||
			!count(arm.checked) ||
			arm.checked > times.size ||
			!count(arm.repeated) ||
			arm.repeated > review.sites ||
			!Array.isArray(arm.rejected) ||
			arm.rejected.some(
				(r) => !r || !times.has(r.ms) || !fraction(r.support) || !name(r.label) || !name(r.reason)
			)
		)
			throw invalid();
	}
	const sites = new Set<string>(),
		used = new Set<number>();
	for (const a of review.anchors) {
		if (
			!a ||
			!times.has(a.ms) ||
			times.get(a.ms) !== a.leg ||
			used.has(a.ms) ||
			!name(a.site) ||
			!name(a.label) ||
			!name(a.record) ||
			sites.has(a.site) ||
			(a.state !== 4 && a.state !== 5) ||
			!fraction(a.support) ||
			!validPosition(a.lat, a.lon) ||
			!Number.isFinite(a.headingDeg) ||
			a.headingDeg < 0 ||
			a.headingDeg >= 360 ||
			a.kind !== 'intersection' ||
			typeof a.checkOnly !== 'boolean' ||
			a.useHeading !== !a.checkOnly
		)
			throw invalid();
		sites.add(a.site);
		used.add(a.ms);
	}
	return review;
}

export function inRange(review: StationReview | undefined, span: Span) {
	return review?.anchors.filter((p) => p.ms >= span.start && p.ms <= span.end) ?? [];
}
