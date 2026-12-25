import type { Pose } from '#lib/align/pose.js';
import type { CaptureSession, MotionPeriod } from '#lib/types/captures.js';

import { reviewQuery, type ReviewSession, type MotionIndex } from './motionSource';
export interface Activity {
	gap?: boolean;
	packets: number;
	cells: number;
	match: number | null;
}
export interface Cloud {
	packets: number;
	returns: number;
	xyz: number[];
}
export interface Span {
	start: number;
	end: number;
}
export interface Anchor extends Pose {
	ms: number;
	kind: 'position' | 'stop' | 'intersection';
	label: string;
	useHeading?: boolean;
	checkOnly?: boolean;
}

export function segment(s: CaptureSession | ReviewSession, p?: MotionPeriod): Span {
	const duration = Math.floor(
		('binding' in s ? Number(s.binding.elapsed_ns) : s.end_ns - s.start_ns) / 1e6
	);
	return p
		? {
				start: Math.max(0, Math.ceil((p.start_ns - s.start_ns) / 1e6)),
				end: Math.min(duration, Math.floor((p.end_ns - s.start_ns) / 1e6))
			}
		: { start: 0, end: duration };
}

export function stamp(ms: number) {
	return (
		Math.floor(ms / 60000) +
		':' +
		(Math.floor(ms / 1000) % 60).toString().padStart(2, '0') +
		'.' +
		Math.floor((ms % 1000) / 100)
	);
}

export const clamp = (ms: number, span: Span) =>
	Math.max(span.start, Math.min(span.end, Math.round(ms)));

// A match compares two adjacent seconds. Require three complete comparisons
// within the selection. Missing packets can never be evidence of a stop.
export function findStops(data: Activity[], span: Span) {
	const stops: Span[] = [];
	let start = -1;
	const end = Math.min(data.length, Math.floor(span.end / 1000));
	for (let i = Math.ceil(span.start / 1000) + 1; i <= end; i++) {
		const a = data[i];
		if (
			i < end &&
			a?.packets &&
			!a.gap &&
			data[i - 1]?.packets &&
			!data[i - 1].gap &&
			(a.match ?? 0) >= 80
		) {
			if (start < 0) start = i;
		} else {
			if (start >= 0 && i - start >= 3) stops.push({ start: start * 1000, end: i * 1000 });
			start = -1;
		}
	}
	return stops;
}

// Offset windows are half open. At an endpoint slide the entire window
// inwards so the last frame can still be inspected.
export function previewWindow(ms: number, span: Span, dense: boolean) {
	const width = Math.min(span.end - span.start, dense ? 1000 : 100);
	const start = clamp(ms - width / 2, { start: span.start, end: span.end - width });
	return { start, end: start + width };
}

export function validPosition(lat: number, lon: number) {
	return (
		Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 85 && Math.abs(lon) <= 180
	);
}

export function draftKey(s: ReviewSession, span: Span) {
	return ['motion-v2', s.session_id, s.binding.motion_clock, s.sourceID, span.start, span.end].join(
		':'
	);
}

export function serialise(s: ReviewSession, span: Span, points: Anchor[]) {
	const utc = (ms: number) => new Date(Math.floor(s.start_ns / 1e6) + ms).toISOString();
	return JSON.stringify(
		{
			source: draftKey(s, span),
			binding: s.binding,
			session: s.session_id,
			segment_ms: span,
			origin_utc: utc(0),
			status: 'manual-unverified',
			anchors: points.map((a) => ({
				...a,
				utc: s.binding.motion_clock === 'pcap' ? utc(a.ms) : undefined
			}))
		},
		null,
		2
	);
}

export function readDraft(json: string, s: ReviewSession, span: Span): Anchor[] {
	const d = JSON.parse(json);
	if (
		d?.source !== draftKey(s, span) ||
		JSON.stringify(d.binding) !== JSON.stringify(s.binding) ||
		!Array.isArray(d.anchors)
	)
		throw new Error('Choose a draft for this session and segment.');
	const times = new Set<number>();
	return d.anchors
		.map((a: Anchor) => {
			if (
				!a ||
				!Number.isSafeInteger(a.ms) ||
				clamp(a.ms, span) !== a.ms ||
				times.has(a.ms) ||
				!validPosition(a.lat, a.lon) ||
				!Number.isFinite(a.headingDeg) ||
				a.headingDeg < 0 ||
				a.headingDeg >= 360 ||
				!['position', 'stop', 'intersection'].includes(a.kind) ||
				typeof a.label !== 'string' ||
				a.label.length > 100 ||
				(a.useHeading !== undefined && typeof a.useHeading !== 'boolean') ||
				(a.checkOnly !== undefined && typeof a.checkOnly !== 'boolean')
			)
				throw new Error('Invalid or duplicate route position.');
			times.add(a.ms);
			const { ms, lat, lon, headingDeg, label, kind } = a;
			return {
				ms,
				lat,
				lon,
				headingDeg,
				label,
				kind,
				...(a.checkOnly !== undefined ? { checkOnly: a.checkOnly } : {}),
				...(a.useHeading !== undefined ? { useHeading: a.useHeading } : {})
			};
		})
		.sort((a: Anchor, b: Anchor) => a.ms - b.ms);
}

async function request(q: URLSearchParams, signal: AbortSignal, span?: Span) {
	if (span) {
		q.set('from_ms', String(span.start));
		q.set('to_ms', String(span.end));
	}
	const res = await fetch('/api/lidar/capture/motion?' + q, { signal });
	if (!res.ok)
		throw new Error(
			(await res.json().catch(() => null))?.error ||
				'Could not read the capture (' + res.status + ').'
		);
	return res.json();
}
export async function activity(id: string, signal: AbortSignal): Promise<MotionIndex> {
	return request(new URLSearchParams({ session_id: id }), signal);
}
export function cloud(session: ReviewSession, span: Span, signal: AbortSignal): Promise<Cloud> {
	return request(reviewQuery(session), signal, span);
}
