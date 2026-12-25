<script lang="ts">
	import { stamp, clamp, type Activity, type Span, type Anchor } from './motion';
	let {
		legs,
		span,
		data,
		ms,
		stops,
		points,
		seek
	}: {
		legs?: { start: number; end: number }[];
		span: Span;
		data: Activity[];
		ms: number;
		stops: Span[];
		points: Anchor[];
		seek: (ms: number) => void;
	} = $props();
	let graph: HTMLCanvasElement;
	let width = $state(0);
	const fraction = (t: number) => (t - span.start) / (span.end - span.start);
	$effect(() => {
		if (!width) return;
		const ctx = graph.getContext('2d');
		if (!ctx) return;
		graph.width = width * 2;
		graph.height = 132;
		ctx.scale(2, 2);
		const first = Math.floor(span.start / 1000),
			last = Math.ceil(span.end / 1000);
		let peak = 1;
		for (let i = first; i < last; i++) peak = Math.max(peak, data[i]?.cells ?? 0);
		const w = Math.max(0.75, (width * 1000) / (span.end - span.start));
		ctx.fillStyle = '#f1f5f9';
		ctx.fillRect(0, 0, width, 66);
		for (const stop of stops) {
			ctx.fillStyle = '#fce7b3';
			ctx.fillRect(
				fraction(stop.start) * width,
				0,
				(fraction(stop.end) - fraction(stop.start)) * width,
				66
			);
		}
		for (let i = first; i < last; i++) {
			const a = data[i];
			if (!a) continue;
			const x = fraction(i * 1000) * width;
			if (!a.packets || a.gap) {
				ctx.fillStyle = '#9aa5b2';
				ctx.fillRect(x, 0, w, 66);
				continue;
			}
			const h = a.match === null ? 0 : (100 - a.match) * 0.45;
			ctx.fillStyle = a.match === null ? '#cbd5e1' : '#168681';
			ctx.fillRect(x, 48 - h, w, Math.max(1, h));
			ctx.fillStyle = '#5477ae';
			ctx.fillRect(x, 65 - (12 * a.cells) / peak, w, (12 * a.cells) / peak);
		}
	});
</script>

<div class="info">
	<strong>Motion timeline</strong>
	<span title="Share of occupied range cells that changed since the last second">
		<i></i> Change
	</span>
	<span title="Occupied range cells per second, scaled to the busiest second">
		<i style="background:#5477ae"></i> Detail
	</span>
	<span><i style="background:#f3c56a"></i> Possible stop</span>
	<span><i style="background:#9aa5b2"></i> Gap or missing packets</span>
	{#if legs && legs.length > 1}<span><i style="background:#8d50aa"></i> SLAM reset</span>{/if}
</div>
<div class="timeline" bind:clientWidth={width}>
	<canvas bind:this={graph} aria-hidden="true"></canvas>
	{#each legs?.slice(1) ?? [] as leg (leg.start)}
		<div class="reset" style:left={fraction(leg.start) * 100 + '%'}></div>
	{/each}
	{#each points as p, i (p.ms)}
		{@const name = [stamp(p.ms), p.kind, p.label].filter(Boolean).join(' · ')}
		<div
			class="position"
			class:compact={points.length > 12 && width < 760}
			class:held={p.checkOnly}
			class:outline={p.kind === 'position' && 'support' in p}
			class:edge={'counts' in p}
			class:model={'halfWidth' in p}
			style:left={fraction(p.ms) * 100 + '%'}
		>
			<button
				class="marker"
				style:top={points.length > 12 ? (i % 3) * 15 - 6 + 'px' : undefined}
				title={name}
				aria-label={'Jump to ' + name}
				onclick={() => seek(p.ms)}
			>
				{i + 1}
			</button>
		</div>
	{/each}
	<div class="cursor" style:left={fraction(ms) * 100 + '%'}></div>
	<input
		type="range"
		min={span.start}
		max={span.end}
		step="1"
		value={ms}
		aria-label="Time along route"
		aria-valuetext={stamp(ms)}
		oninput={(e) => seek(clamp(Math.round(+e.currentTarget.value / 100) * 100, span))}
		onkeydown={(e) => {
			if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
				e.preventDefault();
				seek(clamp(ms + (e.key === 'ArrowLeft' ? -100 : 100), span));
			}
		}}
	/>
</div>
<div class="ticks">
	{#each [0, 0.25, 0.5, 0.75, 1] as p (p)}<span>
			{stamp(span.start + p * (span.end - span.start))}
		</span>{/each}
</div>
<div class="stops">
	{#each stops as stop, i (stop.start)}
		<button
			class:active={ms >= stop.start && ms < stop.end}
			onclick={() => seek((stop.start + stop.end) / 2)}
		>
			Stop {i + 1} · {stamp(stop.start)} · {(stop.end - stop.start) / 1000}s
		</button>
	{:else}
		{#if data.length}<span>No sustained stops detected in this segment.</span>{/if}
	{/each}
</div>

<style>
	.reset {
		position: absolute;
		top: 0;
		bottom: 0;
		width: 3px;
		background: #8d50aa;
		border-inline: 1px solid white;
		box-sizing: content-box;
	}
	.info,
	.ticks,
	.stops {
		display: flex;
		gap: 6px 16px;
		align-items: center;
		flex-wrap: wrap;
		font-size: 12px;
		color: #465970;
	}
	.info strong {
		font-size: 14px;
		color: #152e47;
		margin-right: auto;
	}
	i {
		display: inline-block;
		width: 9px;
		height: 9px;
		border-radius: 2px;
		background: #168681;
		margin-right: 2px;
	}
	.timeline {
		position: relative;
		height: 66px;
		margin: 12px 0 3px;
	}
	.ticks {
		justify-content: space-between;
		font:
			11px ui-monospace,
			monospace;
	}
	canvas,
	input {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
	}
	input {
		cursor: ew-resize;
		opacity: 0;
		margin: 0;
	}
	.timeline:focus-within {
		outline: 2px solid #5a9ece;
		outline-offset: 3px;
	}
	.cursor,
	.position {
		position: absolute;
		top: -3px;
		bottom: 0;
		width: 2px;
		background: #163a7b;
	}
	.cursor {
		background: #d43d50;
		width: 2px;
		box-shadow: 0 0 0 1px white;
	}
	.marker {
		position: absolute;
		z-index: 1;
		top: -6px;
		left: 1px;
		transform: translateX(-50%);
		border-radius: 10px;
		padding: 1px 4px;
		font:
			600 11px/14px ui-monospace,
			monospace;
		min-width: 18px;
		color: white;
		background: #163a7b;
		border: 1px solid white;
	}
	.outline,
	.outline .marker {
		background: #8144ad;
	}
	.edge,
	.edge .marker {
		background: #087c93;
	}
	.model,
	.model .marker {
		background: #9e5a07;
	}
	.held,
	.held .marker {
		background: #be3653;
	}
	.compact .marker:not(:hover, :focus-visible) {
		font-size: 0;
		min-width: 8px;
		padding: 0;
		height: 10px;
		width: 8px;
	}
	.marker:hover,
	.marker:focus-visible {
		background: #245dba;
		border-color: white;
		z-index: 2;
	}
	.cursor::before {
		content: '';
		display: block;
		background: inherit;
		border-radius: 50%;
		width: 10px;
		height: 10px;
		margin: -3px 0 0 -4px;
	}
	.stops {
		gap: 6px;
		margin-top: 9px;
		max-height: 82px;
		overflow: auto;
	}
	button {
		background: #fff8e9;
		border: 1px solid #efcf8c;
		color: #794707;
		border-radius: 6px;
		cursor: pointer;
		padding: 4px 8px;
		font-weight: 600;
		font-variant-numeric: tabular-nums;
	}
	button:hover,
	button.active {
		background: #fee5a4;
		border-color: #c3871a;
	}
	@media (max-width: 500px) {
		.ticks span:nth-child(even) {
			display: none;
		}
	}
</style>
