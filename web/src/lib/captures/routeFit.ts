import settings from '../../../../config/experiments/route-slam/anchor-fit.json';
import { fromLocal, toLocal, wrapDegrees } from '#lib/align/pose.js';
import { matchesSource, type ReviewSession, type MotionSource } from './motionSource';
import type { Anchor, Span, Cloud } from './motion';
import { segment, stamp } from './motion';
import { distance, optimise, radians, rotate, type Control, type Step } from './poseGraph';
import { readStations, type StationReview } from './stations';
import { readCrossings, type CrossingReview } from './crossings';

interface Track {
	forward: Step[];
	reverse: Step[];
}
export interface Odometry {
	crossings?: CrossingReview;
	stations?: StationReview;
	tracks: Track[];
	normal: number[];
	source: MotionSource;
	count: number;
	duration: number;
	voxel: number;
	setting: string;
}
export interface Drift {
	start: number;
	end: number;
	from: string;
	to: string;
	metres: number;
	disagreement: number;
	miss?: number;
	percent?: number;
	check?: boolean;
}
export interface RouteLeg {
	number: number;
	path: Step[];
	reverse: Step[];
	start: number;
	end: number;
	marks: Control[];
	fit: ReturnType<typeof optimise>;
	residuals: { pick: Anchor; metres: number }[];
	drift: Drift[];
}

export function readOdometry(value: unknown, session: ReviewSession): Odometry {
	const d = value as {
		format: string;
		config_sha256: string;
		station_review?: unknown;
		crossing_review?: unknown;
		normal: number[];
		start_ns: string;
		end_ns: string;
		size_bytes: number;
		voxel_m: number;
		setting: string;
		captures: Record<string, string>;
		accepted: number;
		legs: { samples: number[][] }[];
	};
	if (!matchesSource(d, session))
		throw Error('Choose odometry from this recording. The clock or file set differs.');
	// The existing station and crossing observations were timed from
	// receipt-clock sweeps. A v2 pose file alone cannot re-time those labels.
	if (
		session.binding.motion_clock === 'pandar' &&
		(d.station_review !== undefined || d.crossing_review !== undefined)
	)
		throw Error('Station and crossing reviews require the original receipt clock.');
	const duration = segment(session).end;
	const invalid = () => new Error('Invalid odometry. Check timestamps, gaps and pose counts.');
	if (
		!Array.isArray(d.legs) ||
		!d.legs.length ||
		!Number.isFinite(d.voxel_m) ||
		d.voxel_m <= 0 ||
		!Array.isArray(d.normal) ||
		d.normal.length !== 3 ||
		!d.normal.every(Number.isFinite) ||
		Math.abs(Math.hypot(...d.normal) - 1) > 0.0001 ||
		d.normal[2] <= 0 ||
		!Object.values(d.captures).every(
			(hash) => typeof hash === 'string' && /^[a-f0-9]{64}$/.test(hash)
		) ||
		typeof d.setting !== 'string' ||
		d.accepted > 200000
	)
		throw invalid();
	let count = 0,
		last = -1;
	const tracks = d.legs.map(({ samples }) => {
		if (!Array.isArray(samples) || samples.length < 2) throw invalid();
		const forward: Step[] = [],
			reverse: Step[] = [];
		for (const row of samples) {
			if (!Array.isArray(row) || row.length !== 8 || !row.every(Number.isFinite)) throw invalid();
			const [ms, x, y, yaw, r, u, v, z] = row;
			if (
				!Number.isSafeInteger(ms) ||
				!Number.isSafeInteger(r) ||
				r < 0 ||
				ms <= r ||
				ms - r > settings.max_step_ms ||
				ms > duration + settings.endpoint_slack_ms ||
				++count > 200000
			)
				throw invalid();
			if (!forward.length && r <= last) throw invalid();
			for (const [track, t] of [
				[forward, ms],
				[reverse, r]
			] as const) {
				const prev = track.at(-1);
				if (prev && (t <= prev.ms || t - prev.ms > settings.max_step_ms)) throw invalid();
			}
			forward.push({ ms, x, y, yaw });
			reverse.push({ ms: r, x: u, y: v, yaw: z });
			last = ms;
		}
		return { forward, reverse };
	});
	if (count !== d.accepted) throw invalid();
	const times = new Map(tracks.flatMap((t, i) => t.forward.map((p) => [p.ms, i + 1] as const)));
	const stations =
		d.station_review === undefined ? undefined : readStations(d.station_review, times);
	const crossings =
		d.crossing_review === undefined ? undefined : readCrossings(d.crossing_review, times);
	return {
		stations,
		crossings,
		tracks,
		normal: d.normal,
		source: session.binding,
		count,
		duration,
		voxel: d.voxel_m,
		setting: d.setting
	};
}

export function interpolate(path: Step[], ms: number): Step {
	if (ms <= path[0].ms) return path[0];
	if (ms >= path[path.length - 1].ms) return path[path.length - 1];
	let lo = 0,
		hi = path.length - 1;
	while (hi - lo > 1) {
		const mid = (lo + hi) >> 1;
		if (path[mid].ms < ms) lo = mid;
		else hi = mid;
	}
	const a = path[lo],
		b = path[hi],
		f = (ms - a.ms) / (b.ms - a.ms);
	// The levelled headings are unwrapped in the replay.
	return {
		ms,
		x: a.x + f * (b.x - a.x),
		y: a.y + f * (b.y - a.y),
		yaw: a.yaw + f * (b.yaw - a.yaw)
	};
}
export function geographic(origin: Anchor, p: Step) {
	return {
		...fromLocal(origin, { east: p.x, north: p.y }),
		headingDeg: wrapDegrees(-p.yaw / radians)
	};
}

// Compare displacement with the reverse pass on the common clock, aligning
// both poses at the beginning of this interval. This uses no map constraints.
function discrepancy(track: Track, a: number, b: number) {
	const start = Math.max(a, track.forward[0].ms),
		end = Math.min(b, track.reverse.at(-1)!.ms);
	if (end <= start) return NaN;
	const f = interpolate(track.forward, start),
		g = interpolate(track.forward, end);
	const r = interpolate(track.reverse, start),
		s = interpolate(track.reverse, end);
	const d = rotate(s.x - r.x, s.y - r.y, f.yaw - r.yaw);
	return Math.hypot(g.x - f.x - d.x, g.y - f.y - d.y);
}

function intervals(track: Track, leg: RouteLeg, stops: Span[]) {
	const cuts: { ms: number; name: string; mark?: Control }[] = leg.marks.map((mark) => ({
		ms: leg.path[mark.index].ms,
		name: mark.pick.label || mark.pick.kind + ' ' + stamp(mark.pick.ms),
		mark
	}));
	if (cuts.length < 2) {
		cuts.length = 0;
		cuts.push({ ms: leg.start, name: 'Leg start' });
		for (const [i, stop] of stops.entries()) {
			const a = Math.max(stop.start, leg.start),
				b = Math.min(stop.end, leg.end);
			if (b - a >= 1000) cuts.push({ ms: (a + b) / 2, name: 'Stop ' + (i + 1) + '?' });
		}
		cuts.push({ ms: leg.end, name: 'Leg end' });
	}
	const lengths = [0];
	for (let j = 1; j < leg.path.length; j++)
		lengths.push(lengths[j - 1] + distance(leg.path[j], leg.path[j - 1]));
	function station(ms: number) {
		let lo = 0,
			hi = leg.path.length - 1;
		while (hi - lo > 1) {
			const m = (lo + hi) >> 1;
			if (leg.path[m].ms <= ms) lo = m;
			else hi = m;
		}
		return lengths[lo] + distance(leg.path[lo], interpolate(leg.path, ms));
	}
	return cuts.slice(1).map((b, i) => {
		const a = cuts[i];
		const row: Drift = {
			start: a.ms,
			end: b.ms,
			from: a.name,
			to: b.name,
			metres: station(b.ms) - station(a.ms),
			disagreement: discrepancy(track, a.ms, b.ms)
		};
		if (leg.fit && a.mark && b.mark) {
			const { origin, raw } = leg.fit;
			const p = raw[a.mark.index],
				q = raw[b.mark.index];
			const u = toLocal(origin, a.mark.pick.lat, a.mark.pick.lon),
				v = toLocal(origin, b.mark.pick.lat, b.mark.pick.lon);
			row.miss = Math.hypot(v.east - u.east - (q.x - p.x), v.north - u.north - (q.y - p.y));
			if (row.metres >= settings.min_baseline_m) row.percent = (row.miss / row.metres) * 100;
			row.check = a.mark.pick.checkOnly || b.mark.pick.checkOnly;
		}
		return row;
	});
}

export function reviewRoute(odometry: Odometry, span: Span, picks: Anchor[], stops: Span[]) {
	const legs: RouteLeg[] = [];
	for (const [i, track] of odometry.tracks.entries()) {
		const first = track.forward[0].ms,
			last = track.forward.at(-1)!.ms;
		const start = Math.max(first, span.start),
			end = Math.min(last, span.end);
		if (start >= end) continue;
		// Only outer recording boundaries can use a nearby pose. A clock
		// reset never accepts a control on the other side of the break.
		const left = i === 0 && first <= settings.endpoint_slack_ms ? span.start : start;
		const right =
			i === odometry.tracks.length - 1 && odometry.duration - last <= settings.endpoint_slack_ms
				? span.end
				: end;
		const times = new Set([start, end]);
		for (const p of track.forward) if (p.ms > start && p.ms < end) times.add(p.ms);
		// A check between sweeps must not split an odometry factor. Insert
		// that display point only after solving on the original graph.
		const checks = new Set<number>();
		const snapped = new Map<number, Anchor>();
		for (const pick of picks) {
			if (pick.ms < left || pick.ms > right) continue;
			const t = Math.max(start, Math.min(end, pick.ms));
			if (snapped.has(t)) throw Error('Two picks fall on the same end sweep. Keep only one.');
			if (pick.checkOnly && !times.has(t)) checks.add(t);
			times.add(t);
			snapped.set(t, pick);
		}
		const path = [...times].sort((a, b) => a - b).map((t) => interpolate(track.forward, t));
		const marks: Control[] = [];
		path.forEach((p, index) => {
			const pick = snapped.get(p.ms);
			if (pick) marks.push({ index, pick });
		});
		let fit: RouteLeg['fit'];
		if (!checks.size) fit = optimise(path, marks);
		else {
			const samples = path.filter((p) => !checks.has(p.ms));
			const controls: Control[] = [];
			samples.forEach((p, index) => {
				const pick = snapped.get(p.ms);
				if (pick && !pick.checkOnly) controls.push({ pick, index });
			});
			const solved = optimise(samples, controls);
			if (solved) {
				const expand = (steps: Step[]) => {
					let j = 0;
					return path.map((p) => (checks.has(p.ms) ? interpolate(steps, p.ms) : steps[j++]));
				};
				fit = { ...solved, raw: expand(solved.raw), fitted: expand(solved.fitted) };
			}
		}
		const residuals = fit
			? marks.map(({ pick, index }) => {
					const v = toLocal(fit.origin, pick.lat, pick.lon),
						p = fit.fitted[index];
					return { pick, metres: Math.hypot(p.x - v.east, p.y - v.north) };
				})
			: [];
		const common = Math.min(track.reverse.at(-1)!.ms, Math.max(start, track.reverse[0].ms));
		const r = interpolate(track.reverse, common),
			f = interpolate(path, common);
		const reverse = track.reverse
			.filter((p) => p.ms >= start && p.ms <= end)
			.map((p) => {
				const d = rotate(p.x - r.x, p.y - r.y, f.yaw - r.yaw);
				return { ...p, x: f.x + d.x, y: f.y + d.y };
			});
		const leg: RouteLeg = {
			number: i + 1,
			path,
			reverse,
			start,
			end,
			marks,
			fit,
			residuals,
			drift: []
		};
		leg.drift = intervals(track, leg, stops);
		legs.push(leg);
	}
	const used = new Set(legs.flatMap((l) => l.marks.map((m) => m.pick.ms)));
	return { legs, unmatched: picks.filter((p) => !used.has(p.ms)) };
}

// Minimal rotation taking the recorded median road normal onto +Z.
// Use this on the map only. The original cloud stays in sensor axes.
export function levelPreview(scan: Cloud, up: number[]): Cloud {
	const [a, b, c] = up,
		xyz = scan.xyz.slice();
	for (let i = 0; i < xyz.length; i += 3) {
		const x = xyz[i],
			y = xyz[i + 1],
			z = xyz[i + 2],
			dot = a * x + b * y;
		const offset = dot / (1 + c) + z;
		xyz[i] = x - a * offset;
		xyz[i + 1] = y - b * offset;
		xyz[i + 2] = dot + c * z;
	}
	return { ...scan, xyz };
}
