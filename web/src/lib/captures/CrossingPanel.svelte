<script lang="ts">
	import OutlineComparison from './OutlineComparison.svelte';
	import { withEdges, type CrossingMode, type PairedCheck, type OutlinePick } from './outlines';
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
		fitMode,
		changeFit,
		outlines,
		pairs
	}: {
		review: CrossingReview;
		span: Span;
		leg?: RouteLeg;
		ms: number;
		seek: (ms: number, group?: string) => void;
		draft: () => void;
		fitMode: CrossingMode;
		changeFit: (mode: CrossingMode) => void;
		outlines: OutlinePick[];
		pairs: PairedCheck[];
	} = $props();
	const parkOnly = $derived(fitMode === 'park');
	const roadFit = $derived(withEdges(fitMode));
	const roads = $derived(outlines.filter((p) => p.counts));
	const walls = $derived(outlines.filter((p) => !p.counts));
	const checking = $derived(review.outlines && !parkOnly && fitMode !== 'base');
	const changes = $derived(new Map(pairs.map((r) => [r.ms, r])));
	const groups = { approach: 'Before park', park: 'Park turns', sunset: 'Sunset' };
	const visible = $derived(review.anchors.filter((a) => a.ms >= span.start && a.ms <= span.end));
	const current = $derived(visible.findLast((a) => a.ms <= ms) ?? visible[0]);
	const group = $derived(current?.group ?? 'approach');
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
			<select
				aria-label="Crossing fit"
				value={fitMode}
				onchange={(e) => changeFit(e.currentTarget.value as CrossingMode)}
			>
				{#if review.outlines}
					{#if review.outlines.edges}
						{#if review.outlines.edges.model}
							<option value="inferred">Road edges + park model (trial)</option>
						{/if}
						<option value="combined">Outlines + road edges</option>
						<option value="conservative">Outlines + strict road edges</option>
					{/if}
					<option value="strong">Crossings + strongest outlines</option>
					<option value="strict">Crossings + strict outlines</option>
					<option value="exploratory">Crossings + broader outlines</option>
				{/if}
				<option value="base">
					{review.outlines ? 'Crossings only' : 'Turns + selected openings'}
				</option>
				<option value="park">Park turns only</option>
			</select>
		</label>
		<button onclick={draft}>Show my draft</button>
	</div>
	{#if checking && review.outlines}
		<OutlineComparison {pairs} {roadFit} {ms} {seek} />
		{#if roadFit && review.outlines.edges}
			{@const model = fitMode === 'inferred' ? review.outlines.edges.model : undefined}
			{#if model}<p>
					{roads.filter((p) => p.halfWidth).length} of {roads.length} road anchors in range use assumed
					widths near Fulton and through the park. Brown markers show these estimates. No checks lie inside
					the park. Treat this fit as experimental.
				</p>{/if}
			<details>
				<summary>
					{roads.length} road anchors in range · {review.outlines.edges.windows.reduce(
						(a, b) => a + b,
						0
					)} mapped windows{model ? ' + ' + model.windows + ' model windows' : ''} across the recording
				</summary>
				<p>
					Blue-green lines mark kerbs and road edges. Gold lines mark islands, including medians.
					Select a match to see its scan. Percentages show the least support across the four trials.
					The map has gaps. There are no withheld checks inside the park.
				</p>
				{#each review.outlines.edges.windows as count, i (i)}
					<div class="wallrow roads">
						<b>Leg {i + 1} · {count} windows</b>
						{#each roads.filter((p) => p.leg === i + 1) as pin (pin.ms)}
							<button
								class:active={pin.ms === ms}
								onclick={() => seek(pin.ms)}
								title={pin.halfWidth
									? `${pin.sweeps} sweeps · ${pin.counts?.MODEL} samples near inferred edges`
									: `${pin.sweeps} sweeps · ${(pin.counts?.CURBS ?? 0) + (pin.counts?.CURBS_ALT ?? 0)} kerb samples · ${pin.counts?.ISLANDS ?? 0} island samples`}
							>
								{stamp(pin.ms)} · {(pin.support * 100).toFixed(0)}%{pin.halfWidth
									? ' · model ±' + pin.halfWidth + ' m'
									: pin.counts?.ISLANDS
										? ' · island'
										: ''}
							</button>
						{:else}<span>No anchor in range</span>{/each}
					</div>
				{/each}
			</details>
		{/if}
		<details>
			<summary>
				{walls.length} outline anchors in range · {review.outlines.windows.reduce(
					(a, b) => a + b,
					0
				)} windows searched across the recording
			</summary>
			<p>
				Violet marks show provisional matches to building outlines. Each fit uses two grid sizes and
				alternating sweeps. Strongest requires 40% support and a 3% lead. Strict requires 30% and a
				20% lead. Broader requires 30% and allows ties. The graph fits each leg separately. Only leg {review.leg}
				has crossing checks.
			</p>
			{#if outlines.some((p) => p.strictPair)}
				<p>
					An asterisk marks a pair of strict matches at least 140 m apart on a short leg where the
					usual 160 m spacing left too few controls.
				</p>
			{/if}
			{#each review.outlines.windows as count, i (i)}
				{@const pins = walls.filter((p) => p.leg === i + 1)}
				<div class="wallrow">
					<b>Leg {i + 1} · {count} windows</b>
					{#each pins as pin (pin.ms)}
						<button class:active={pin.ms === ms} onclick={() => seek(pin.ms)}>
							{stamp(pin.ms)} · {(pin.support * 100).toFixed(0)}%{pin.strictPair ? '*' : ''}
						</button>
					{:else}<span>No anchor in range</span>{/each}
				</div>
			{/each}
		</details>
	{/if}
	<div class="stats">
		<b>{leg?.marks.filter((m) => !m.pick.checkOnly).length ?? 0} controls on leg {review.leg}</b>
		{#if checking}<strong>
				{walls.length} outlines{roadFit ? ' + ' + roads.length + ' road anchors' : ''} across visible
				legs
			</strong>{:else if summary !== undefined}
			<strong>{groups[group]} · {held.length} withheld · {summary.toFixed(1)} m median miss</strong>
		{:else if !leg?.fit}
			<strong>Too few controls in this range. Widen the selection to measure drift.</strong>
		{/if}
		<span>
			Blue controls · Rose checks · {checking
				? roadFit
					? 'Violet outlines · Blue-green road anchors · Outlines → with roads'
					: 'Violet outlines · Crossings only → with outlines'
				: 'Distance from fitted path to mapped crossing at scan time'}
		</span>
	</div>
	{#key group}<div class="strip">
			{#each rows as p (p.ms)}
				{@const e = errors.get(p.ms)}
				{@const change = changes.get(p.ms)}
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
						{#if change}{change.before.toFixed(2)} →
							<em class:worse={change.change > 0.005}>{change.after.toFixed(2)} m</em>
						{:else}{stamp(p.ms)} · {p.checkOnly ? 'Withheld' : check ? 'Unused' : 'Control'} · {e ===
							undefined
								? '—'
								: e.toFixed(1) + ' m'}{/if}
					</span>
				</button>
			{/each}
		</div>{/key}
	<details>
		<summary>Provisional street matches · {review.missed.length} unmatched in this leg</summary>
		<p>
			Turn names come from the proposed route. Long side returns time the other crossings. Street
			spacing helps assign names, so withheld errors also include association, lane offset and
			timing. Every comparison uses the original withheld set. Each clock break starts a new leg.
		</p>
		{#if review.missed.length}<p>
				Map only, omitted from fit and checks · {review.missed.map((m) => m.label).join(', ')}
			</p>{/if}
	</details>
</section>

<style>
	.wallrow {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 6px;
		margin: 7px 0;
	}
	.wallrow button {
		color: #6c3698;
		border-color: #dbcdea;
	}
	.wallrow button.active {
		background: #f1e9fa;
	}
	.roads button {
		color: #01637a;
		border-color: #a1ccd5;
	}
	.roads button.active {
		background: #d5f2f3;
	}
	em {
		font-style: normal;
		font-weight: 650;
		color: #006e61;
	}
	em.worse {
		color: #a62442;
	}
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
