import { type ReviewSession } from './motionSource';
import type { MotionPeriod } from '#lib/types/captures.js';
import {
	activity,
	cloud,
	draftKey,
	findStops,
	previewWindow,
	readDraft,
	segment,
	serialise,
	stamp,
	type Anchor
} from './motion';
const session = {
	session_id: 'a & b',
	start_ns: 1800000000000000000,
	end_ns: 1800000009123456000,
	size_bytes: 300,
	file_count: 1,
	root_id: 'r',
	covered_ns: 0,
	lost_ns: 0,
	worst_seam: 'seamless',
	derived_at_ns: 0,
	binding: {
		start_ns: '1800000000000000000',
		end_ns: '1800000009123456000',
		size_bytes: 300,
		elapsed_ns: '9123456000',
		parts: ['test'],
		captures: { test: 'a'.repeat(64) },
		motion_clock: 'pcap'
	},
	sourceID: 'a'.repeat(64)
} satisfies ReviewSession;
const span = segment(session);
const mark: Anchor = {
	ms: 4500,
	lat: 37.79,
	lon: -122.44,
	headingDeg: 16,
	label: 'Crossing',
	kind: 'intersection'
};

describe('motion review', () => {
	it('uses session time even inside a period and slides previews at the ends', () => {
		expect(span).toEqual({ start: 0, end: 9123 });
		const p = segment(session, {
			start_ns: session.start_ns + 1000500000,
			end_ns: session.start_ns + 6400600000
		} as MotionPeriod);
		expect(p).toEqual({ start: 1001, end: 6400 });
		expect(previewWindow(1001, p, false)).toEqual({ start: 1001, end: 1101 });
		expect(previewWindow(6395, p, true)).toEqual({ start: 5400, end: 6400 });
		expect(previewWindow(3000, p, false)).toEqual({ start: 2950, end: 3050 });
		expect(previewWindow(3190, { start: 3180, end: 3200 }, true)).toEqual({
			start: 3180,
			end: 3200
		});
		expect(stamp(656789)).toBe('10:56.7');
	});
	it('requires adjacent seconds with usable returns and excludes partial or out-of-period comparisons', () => {
		const values = [null, 90, 80, 99, 79, 90, 90, 90, 90].map((match) => ({
			match,
			packets: 1500,
			cells: 5000
		}));
		expect(findStops(values, span)).toEqual([
			{ start: 1000, end: 4000 },
			{ start: 5000, end: 9000 }
		]);
		expect(findStops(values, { start: 5, end: 7800 })).toEqual([]);
		expect(
			findStops(
				values.map((a, i) => ({ ...a, gap: i === 2 || i === 6 })),
				span
			)
		).toEqual([]);
		values[5].packets = 0;
		values[2].match = null;
		expect(findStops(values, span)).toEqual([]);
		expect(findStops([], span)).toEqual([]);
	});
	it('restores time-ordered unverified placements and rejects foreign and invalid data', () => {
		const json = serialise(session, span, [mark, { ...mark, ms: 0 }]);
		expect(JSON.parse(json).status).toBe('manual-unverified');
		expect(JSON.parse(json).anchors[0].utc).toBe(
			new Date(session.start_ns / 1e6 + 4500).toISOString()
		);
		expect(readDraft(json, session, span)).toEqual([{ ...mark, ms: 0 }, mark]);
		expect(draftKey(session, span)).not.toBe(
			draftKey({ ...session, sourceID: 'b'.repeat(64) }, span)
		);
		expect(() => readDraft(json, { ...session, session_id: 'other' }, span)).toThrow();
		expect(() => readDraft(json, session, { ...span, start: 1 })).toThrow();
		for (const bad of [
			{ ms: -1 },
			{ ms: 9124 },
			{ ms: 1.25 },
			{ lat: 91 },
			{ lon: 181 },
			{ headingDeg: 360 },
			{ kind: 'solved' },
			{ label: null }
		]) {
			expect(() =>
				readDraft(serialise(session, span, [{ ...mark, ...bad } as Anchor]), session, span)
			).toThrow();
		}
		expect(() => readDraft(serialise(session, span, [mark, mark]), session, span)).toThrow();
	});
	it('uses abortable session-scoped API requests and propagates failures', async () => {
		const orig = globalThis.fetch;
		const fetch = jest
			.fn()
			.mockResolvedValueOnce({ ok: true, json: async () => ({ activity: [] }) })
			.mockResolvedValueOnce({ ok: true, json: async () => ({ xyz: [] }) })
			.mockResolvedValueOnce({ ok: false, status: 409, json: async () => ({ error: 'Rescan' }) });
		globalThis.fetch = fetch;
		try {
			const signal = new AbortController().signal;
			expect(await activity(session.session_id, signal)).toEqual({ activity: [] });
			expect(await cloud(session, { start: 50, end: 150 }, signal)).toEqual({ xyz: [] });
			expect(fetch).toHaveBeenCalledWith(
				'/api/lidar/capture/motion?session_id=a+%26+b&clock=pcap&source_id=' +
					session.sourceID +
					'&from_ms=50&to_ms=150',
				{ signal }
			);
			await expect(activity(session.session_id, signal)).rejects.toThrow('Rescan');
		} finally {
			globalThis.fetch = orig;
		}
	});
});
