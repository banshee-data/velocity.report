import type { CaptureSession } from '#lib/types/captures.js';
import type { Activity } from './motion';

export type Clock = 'pcap' | 'pandar';
export interface MotionSource {
	start_ns: string;
	end_ns: string;
	elapsed_ns: string;
	motion_clock: Clock;
	parts: string[];
	captures: Record<string, string>;
	size_bytes: number;
}
export interface Timing {
	packets: number;
	min_sensor_us: number;
	max_sensor_us: number;
}
export interface Gap {
	receipt_ms: number;
	sensor_ms: number;
	delay_us: number;
}
interface Timeline {
	source: MotionSource;
	source_id: string;
	activity: Activity[];
}
export interface MotionIndex extends Timeline {
	sensor?: Timeline;
	pandar_timing?: Timing;
	receipt_gaps?: Gap[];
	gap_count: number;
}

export type ReviewSession = CaptureSession & {
	binding: MotionSource;
	sourceID: string;
	timing?: Timing;
};

export function bindSession(s: CaptureSession, index: MotionIndex, clock: Clock): ReviewSession {
	const selected = clock === 'pandar' ? index.sensor : index;
	const source = selected?.source;
	if (
		!selected ||
		!source ||
		!/^[a-f0-9]{64}$/.test(selected.source_id) ||
		source.motion_clock !== clock ||
		Number(source.start_ns) !== s.start_ns ||
		Number(source.end_ns) !== s.end_ns ||
		source.size_bytes !== s.size_bytes ||
		!/^\d+$/.test(source.elapsed_ns) ||
		!Number.isSafeInteger(Number(source.elapsed_ns)) ||
		Number(source.elapsed_ns) <= 0 ||
		source.parts.length !== s.file_count ||
		new Set(source.parts).size !== s.file_count ||
		Object.keys(source.captures).length !== s.file_count ||
		!source.parts.every((name) => /^[a-f0-9]{64}$/.test(source.captures[name])) ||
		(clock === 'pandar' && !index.pandar_timing)
	)
		throw Error('Capture identity or clock unavailable. Reopen the indexed recording.');
	return { ...s, binding: source, sourceID: selected.source_id, timing: index.pandar_timing };
}

export const recipes = {
	pcap: '4af7e708a1ce38d82fee4fc90fb46be7d24070f894b39f9c6368f7044ed2b3a0',
	pandar: '5038ec0e2dac3fc95c1cb821b5e2cd78e783122d2d349cb1eb2dda4cadbd8ff6'
};

// v1 was frozen before explicit time axes. Only allow the original PCAP
// recipe on its own timeline. All new exports must state both order and clock.
export function matchesSource(
	d: Partial<MotionSource> & { format: string; config_sha256: string; pandar_timing?: Timing },
	s: ReviewSession
) {
	const b = s.binding;
	if (
		!d ||
		d.config_sha256 !== recipes[b.motion_clock] ||
		d.start_ns !== b.start_ns ||
		d.end_ns !== b.end_ns ||
		d.size_bytes !== b.size_bytes ||
		Object.keys(d.captures ?? {}).length !== b.parts.length ||
		!b.parts.every((p) => d.captures?.[p] === b.captures[p])
	)
		return false;
	if (b.motion_clock === 'pcap') {
		if (d.pandar_timing !== undefined) return false;
		if (d.format === 'motion-odometry-v1')
			return (
				d.motion_clock === undefined &&
				d.parts === undefined &&
				d.elapsed_ns === undefined &&
				b.parts.every((v, i) => !i || v > b.parts[i - 1])
			);
	} else if (
		!s.timing ||
		!d.pandar_timing ||
		d.pandar_timing.packets !== s.timing.packets ||
		d.pandar_timing.min_sensor_us !== s.timing.min_sensor_us ||
		d.pandar_timing.max_sensor_us !== s.timing.max_sensor_us
	)
		return false;
	return (
		d.format === 'motion-odometry-v2' &&
		d.motion_clock === b.motion_clock &&
		d.elapsed_ns === b.elapsed_ns &&
		Array.isArray(d.parts) &&
		d.parts.length === b.parts.length &&
		d.parts.every((v, i) => v === b.parts[i])
	);
}

export function reviewQuery(s: ReviewSession) {
	return new URLSearchParams({
		session_id: s.session_id,
		clock: s.binding.motion_clock,
		source_id: s.sourceID
	});
}
