import type { Pose } from '#lib/align/pose.js';
import type { CaptureSession, MotionPeriod } from '#lib/types/captures.js';

export interface Activity {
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

export function segment(s: CaptureSession, p?: MotionPeriod): Span {
	const duration = Math.floor((s.end_ns - s.start_ns) / 1e6);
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
		if (i < end && a?.packets && data[i - 1]?.packets && (a.match ?? 0) >= 80) {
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

export function draftKey(s: CaptureSession, span: Span) {
	return ['motion-v1', s.session_id, s.start_ns, s.end_ns, span.start, span.end].join(':');
}

export function serialise(s: CaptureSession, span: Span, points: Anchor[]) {
	const utc = (ms: number) => new Date(Math.floor(s.start_ns / 1e6) + ms).toISOString();
	return JSON.stringify(
		{
			source: draftKey(s, span),
			session: s.session_id,
			segment_ms: span,
			origin_utc: utc(0),
			status: 'manual-unverified',
			anchors: points.map((a) => ({ ...a, utc: utc(a.ms) }))
		},
		null,
		2
	);
}

export function readDraft(json: string, s: CaptureSession, span: Span): Anchor[] {
	const d = JSON.parse(json);
	if (d?.source !== draftKey(s, span) || !Array.isArray(d.anchors))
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
				...(a.checkOnly ? { checkOnly: true } : {}),
				...(a.useHeading ? { useHeading: true } : {})
			};
		})
		.sort((a: Anchor, b: Anchor) => a.ms - b.ms);
}

async function request(id: string, signal: AbortSignal, span?: Span) {
	const q = new URLSearchParams({ session_id: id });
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
export async function activity(id: string, signal: AbortSignal): Promise<Activity[]> {
	return (await request(id, signal)).activity;
}
export function cloud(id: string, span: Span, signal: AbortSignal): Promise<Cloud> {
	return request(id, signal, span);
}
