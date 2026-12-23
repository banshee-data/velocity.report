<script lang="ts">
	import { stamp, type Span } from './motion';
	import { median, type CrossingReview } from './crossings';
	import type { RouteLeg } from './routeFit';

	let {
		review,
		span,
		leg,
		ms,
		seek,
		draft,
		parkOnly = $bindable()
	}: {
		review: CrossingReview;
		span: Span;
		leg?: RouteLeg;
		ms: number;
		seek: (ms: number, group?: string) => void;
		draft: () => void;
		parkOnly: boolean;
	} = $props();
	const groups = { approach: 'Before park', park: 'Park turns', sunset: 'Sunset' };
	const visible = $derived(review.anchors.filter((a) => a.ms >= span.start && a.ms <= span.end));
	const current = $derived(visible.findLast((a) => a.ms <= ms) ?? visible[0]);
	const group = $derived(current?.group);
	const rows = $derived(visible.filter((p) => p.group === group));
	const errors = $derived(new Map(leg?.residuals.map((r) => [r.pick.ms, r.metres])));
	const held = $derived(rows.filter((p) => p.checkOnly));
	const summary = $derived(
		median(held.flatMap((p) => (errors.has(p.ms) ? [errors.get(p.ms)!] : [])))
	);
</script>

<section aria-label="Crossing review">
	<div class="head">
		<h2>Crossings · provisional</h2>
		{#each Object.entries(groups) as [key, title] (key)}
			{@const subset = visible.filter((p) => p.group === key)}
			{#if subset.length}
				<button
					aria-pressed={group === key}
					onclick={() => {
						seek(subset[0].ms, key);
					}}
				>
					{title} · {subset.length}
				</button>
			{/if}
		{/each}
		<span class="push"></span>
		<label>
			Fit
			<select aria-label="Crossing fit" bind:value={parkOnly}>
				<option value={false}>Turns + selected openings</option>
				<option value={true}>Park turns only</option>
			</select>
		</label>
		<button onclick={draft}>Show my draft</button>
	</div>
	<div class="stats">
		<b>{leg?.marks.filter((m) => !m.pick.checkOnly).length ?? 0} controls on leg {review.leg}</b>
		{#if summary !== undefined}
			<strong>{groups[group]} · {held.length} withheld · {summary.toFixed(1)} m median miss</strong>
		{:else if !leg?.fit}
			<strong>Too few controls in this range. Widen the selection to measure drift.</strong>
		{/if}
		<span>
			Blue controls · Rose checks · Distance from fitted path to mapped crossing at scan time
		</span>
	</div>
	{#key group}<div class="strip">
			{#each rows as p (p.ms)}
				{@const e = errors.get(p.ms)}
				{@const check = p.checkOnly || (parkOnly && p.group !== 'park')}
				<button
					class:held={check}
					class:active={p.ms === current?.ms && ms >= p.ms}
					onclick={() => seek(p.ms)}
					title={p.source === 'opening'
						? `${p.sweeps} sweeps · ${p.rays} side returns · ${p.offset_m} m along route from predicted crossing`
						: 'Provisional turn from heading change'}
				>
					<b>{p.label}</b><span>
						{stamp(p.ms)} · {p.checkOnly ? 'Withheld' : check ? 'Unused' : 'Control'} · {e ===
						undefined
							? '—'
							: e.toFixed(1) + ' m'}
					</span>
				</button>
			{/each}
		</div>{/key}
	<details>
		<summary>Provisional street matches · {review.missed.length} unmatched in this leg</summary>
		<p>
			Turn names come from the proposed route. Long side returns time the other crossings. Street
			spacing helps assign names, so withheld errors also include association, lane offset and
			timing. The median uses the original withheld set in both fits. Each clock break starts a new
			leg.
		</p>
		{#if review.missed.length}<p>
				Map only, omitted from fit and checks · {review.missed.map((m) => m.label).join(', ')}
			</p>{/if}
	</details>
</section>

<style>
	section {
		margin-top: 12px;
		background: white;
		border: 1px solid #d6e0e9;
		border-radius: 11px;
		padding: 12px 16px;
		color: #16334e;
		font-size: 12px;
	}
	.head,
	.stats,
	.strip {
		display: flex;
		align-items: center;
		gap: 6px 10px;
		flex-wrap: wrap;
	}
	h2 {
		font-weight: 650;
		font-size: 15px;
		margin-right: 6px;
	}
	button,
	select {
		border: 1px solid #c3d1de;
		border-radius: 6px;
		padding: 5px 9px;
		cursor: pointer;
		font-weight: 600;
		background: white;
		color: #18374d;
		font-size: 12px;
	}
	button:hover,
	select:hover {
		border-color: #147976;
	}
	button[aria-pressed='true'] {
		background: #006f6c;
		color: white;
		border-color: #006f6c;
	}
	.push {
		flex: 1;
	}
	.stats {
		margin: 9px 0;
		color: #53687c;
	}
	strong {
		color: #aa2d53;
	}
	.strip {
		gap: 6px;
		max-height: 126px;
		overflow: auto;
		padding: 2px;
	}
	.strip button {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 2px;
		background: #f4f8ff;
		border-left: 4px solid #174d96;
		font-variant-numeric: tabular-nums;
	}
	.strip button.held {
		background: #fff6f8;
		border-left-color: #be3653;
	}
	.strip button.active {
		outline: 2px solid #087875;
	}
	.strip span {
		font-weight: 400;
		color: #435c74;
	}
	details {
		margin-top: 8px;
		color: #53687c;
	}
	summary {
		cursor: pointer;
	}
	p {
		margin-top: 5px;
	}
</style>
