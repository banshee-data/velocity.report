import type { Clock, Gap } from './motionSource';
import type { Anchor, Activity, Span } from './motion';
import type { RouteLeg } from './routeFit';

type Flag = { ms: number; label: string; reason: string };

export function triage(
	legs: RouteLeg[],
	unmatched: Anchor[],
	span: Span,
	clock: Clock,
	gaps: Gap[],
	data: Activity[]
) {
	const evidence: Flag[] = [],
		timing: Flag[] = [],
		drift: Flag[] = [];
	const checks = legs
		.flatMap((l) => l.residuals.filter((r) => r.pick.checkOnly))
		.sort((a, b) => b.metres - a.metres);
	const add = (list: Flag[], ms: number, label: string, reason: string) => {
		if (ms >= span.start && ms <= span.end) list.push({ ms, label, reason });
	};
	if (!legs.length)
		add(evidence, span.start, 'No trajectory', 'No matching poses or verified endpoints');
	for (const leg of legs) {
		const name = 'Leg ' + leg.number;
		const controls = leg.marks.filter((m) => !m.pick.checkOnly);
		const checks = leg.residuals.filter((r) => r.pick.checkOnly);
		const reason = !leg.fit
			? 'Insufficient control geometry'
			: controls.length < 2
				? 'Single control'
				: !checks.length
					? 'No withheld check'
					: 'Provisional fit';
		for (const [label, ms] of [
			['start', leg.start],
			['end', leg.end]
		] as const)
			add(evidence, ms, name + ' ' + label, reason + ' · endpoint unverified');

		const worst = leg.drift
			.filter((r) => Number.isFinite(r.disagreement))
			.sort((a, b) => b.disagreement - a.disagreement)[0];
		if (worst)
			add(
				evidence,
				worst.end,
				name + ' · largest interval disagreement',
				worst.disagreement.toFixed(2) + ' m forward/reverse'
			);
	}
	for (const { pick, metres } of checks)
		add(drift, pick.ms, pick.label || 'Check', metres.toFixed(2) + ' m withheld miss');
	for (const p of unmatched) add(evidence, p.ms, p.label || 'Pick', 'Outside pose coverage');
	for (const gap of gaps)
		add(
			timing,
			clock === 'pandar' ? gap.sensor_ms : gap.receipt_ms,
			'PCAP receipt ' + (gap.delay_us / 1000).toFixed(3) + ' ms',
			clock === 'pandar' ? 'Sensor sequence continuous' : 'Receipt timing unreliable'
		);
	const first = Math.floor(span.start / 1000);
	for (let i = first; i < data.length; i++)
		if (!data[i].packets && (i === first || data[i - 1].packets))
			add(timing, Math.max(i * 1000, span.start), 'Missing packets', 'No stop evidence');
	return { evidence, drift, timing };
}
