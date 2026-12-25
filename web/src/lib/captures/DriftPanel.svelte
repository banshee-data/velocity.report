<script lang="ts">
	import { stamp, type Anchor } from './motion';
	import { geographic, interpolate, type RouteLeg, type Odometry } from './routeFit';
	import { withEdges, type CrossingMode, type PairedCheck } from './outlines';
	import type { Step } from './poseGraph';

	let {
		streets,
		parkOnly,
		fitMode,
		pairs,
		automatic,
		legs,
		ms,
		unmatched,
		seek,
		refit,
		odometry
	}: {
		streets: boolean;
		parkOnly: boolean;
		fitMode: CrossingMode;
		pairs: PairedCheck[];
		automatic: boolean;
		legs: RouteLeg[];
		ms: number;
		unmatched: Anchor[];
		seek: (ms: number) => void;
		refit: () => void;
		odometry: Odometry;
	} = $props();
	const active = $derived(legs.find((leg) => ms >= leg.start && ms <= leg.end));
	const leg = $derived(
		active ?? legs.find((l) => l.marks.some((m) => m.pick.ms === ms)) ?? legs[0]
	);
	const metric = (d: number | undefined) =>
		d === undefined || !Number.isFinite(d) ? '—' : d.toFixed(2) + ' m';
	function diagram(leg: RouteLeg) {
		let minX = Infinity,
			maxX = -Infinity,
			minY = Infinity,
			maxY = -Infinity;
		for (const path of [leg.path, leg.reverse])
			for (const p of path) {
				minX = Math.min(minX, p.x);
				minY = Math.min(minY, p.y);
				maxX = Math.max(maxX, p.x);
				maxY = Math.max(maxY, p.y);
			}
		const scale = Math.min(360 / Math.max(0.1, maxX - minX), 166 / Math.max(0.1, maxY - minY));
		const xy = (p: Step) => [
			192 + (p.x - (maxX + minX) / 2) * scale,
			94 - (p.y - (maxY + minY) / 2) * scale
		];
		const line = (path: Step[]) =>
			path
				.filter(
					(_, i) => i % Math.max(1, Math.floor(path.length / 1800)) === 0 || i === path.length - 1
				)
				.map((p) =>
					xy(p)
						.map((n) => n.toFixed(1))
						.join(',')
				)
				.join(' ');
		return { path: line(leg.path), back: line(leg.reverse), xy };
	}
	const plot = $derived(leg ? diagram(leg) : undefined);
	const cursor = $derived(leg && plot ? plot.xy(interpolate(leg.path, ms)) : undefined);
	function download() {
		const content = legs
			.filter((l) => l.fit)
			.map((l) => {
				const fit = l.fit!;
				return {
					leg: l.number,
					poses: fit.fitted.map((p) => ({ ms: p.ms, ...geographic(fit.origin, p) })),
					controls: l.residuals,
					intervals: l.drift
				};
			});
		const a = document.createElement('a');
		a.download = 'motion-fit-' + legs[0].start + '-' + legs.at(-1)!.end + '.json';
		a.href = URL.createObjectURL(
			new Blob(
				[
					JSON.stringify({
						status: streets
							? odometry.crossings?.outlines && fitMode !== 'base' && !parkOnly
								? withEdges(fitMode)
									? 'provisional-road-edges'
									: 'provisional-outlines'
								: 'provisional-crossings'
							: automatic
								? 'station-review-only'
								: 'manual-unverified',
						crossingReview: streets
							? {
									recipe: odometry.crossings?.recipe,
									park: odometry.crossings?.park,
									openings: odometry.crossings?.openings,
									parkOnly,
									...(odometry.crossings?.outlines
										? {
												fitMode,
												outlineRecipe: odometry.crossings.outlines.recipe,
												outlineScores: odometry.crossings.outlines.scores,
												...(withEdges(fitMode)
													? {
															baseline: 'strong',
															edgeRecipe: odometry.crossings.outlines.edges?.recipe,
															edgeExtraction: odometry.crossings.outlines.edges?.extraction,
															edgeScores: odometry.crossings.outlines.edges?.scores,
															...(fitMode === 'inferred'
																? {
																		modelRecipe: odometry.crossings.outlines.edges?.model?.recipe,
																		modelScores: odometry.crossings.outlines.edges?.model?.scores
																	}
																: {})
														}
													: {}),
												comparison: pairs
											}
										: {}),
									missed: odometry.crossings?.missed
								}
							: undefined,
						stationChecks: automatic ? odometry.stations?.arms : undefined,
						clock: odometry.source.motion_clock,
						unit: 'elapsed ms',
						source: odometry.source,
						voxel_m: odometry.voxel,
						setting: odometry.setting,
						unmatched,
						legs: content
					})
				],
				{ type: 'application/json' }
			)
		);
		a.click();
		setTimeout(() => URL.revokeObjectURL(a.href), 1000);
	}
</script>

<section id="motion-drift">
	<header>
		<h2>SLAM route & drift</h2>
		<span>{odometry.voxel * 100} cm · {odometry.setting}</span>
		{#each legs as l (l.number)}
			<button class:active={l === leg} onclick={() => seek(l.start)}>
				Leg {l.number} · {stamp(l.start)}
			</button>
		{/each}
		<span class="push"></span>
		<button
			onclick={() => document.getElementById('motion-map')?.scrollIntoView({ block: 'start' })}
		>
			Back to map ↑
		</button>
		<button onclick={refit}>Rerun fit</button>
		<button disabled={!legs.some((l) => l.fit)} onclick={download}>Export fitted route</button>
	</header>
	{#if unmatched.length}<p class="warn">
			{unmatched.length} picks outside pose coverage. No fit crosses a clock break.
		</p>{/if}
	{#if leg && plot && cursor}
		<div class="grid">
			<div class="sketch">
				<div class="legend"><b>Local metres</b> <span>━ Forward</span><span>┅ Reverse</span></div>
				<svg viewBox="0 0 384 188" role="img" aria-label={'Local odometry for leg ' + leg.number}>
					<polyline points={plot.path} fill="none" stroke="#59e2c2" stroke-width="2.6" />
					<polyline
						points={plot.back}
						fill="none"
						stroke="#fdba74"
						stroke-width="1.6"
						stroke-dasharray="4 3"
					/>
					{#each leg.marks as mark (mark.pick.ms)}
						{@const xy = plot.xy(leg.path[mark.index])}
						<circle
							cx={xy[0]}
							cy={xy[1]}
							r="4"
							fill={mark.pick.checkOnly ? '#f9a8d4' : '#c9e3ff'}
						/>
					{/each}
					{#if active}<circle
							cx={cursor[0]}
							cy={cursor[1]}
							r="5"
							fill="#ef4767"
							stroke="white"
							stroke-width="2"
						/>{/if}
				</svg>
				<div class="legend">{stamp(leg.start)} – {stamp(leg.end)} · {leg.marks.length} picks</div>
			</div>
			<div class="details">
				{#if !leg.fit}
					<p>
						<b>Local trajectory.</b> Save two positions at least 10 m apart in this leg, or save one with
						a known sensor bearing. Each clock break starts a separate fit.
					</p>
				{:else}
					<p>
						<b>Fitted to {leg.marks.filter((m) => !m.pick.checkOnly).length} picks.</b>
						{leg.fit.bearingUsed
							? 'Initial orientation uses a marked bearing.'
							: 'Initial orientation uses the picked positions.'} Select Fit route on the map to see the
						full trace.
					</p>
				{/if}
				<div class="table-scroll">
					<table>
						<thead>
							<tr>
								<th>Interval</th><th>Travel</th><th
									title="Horizontal separation between the forward and reverse displacement, aligned at the start of this interval"
								>
									Fwd / rev
								</th><th
									title="Difference between the original displacement and the two map picks, before pose optimisation"
								>
									Map miss
								</th><th>Miss / travel</th>
							</tr>
						</thead>
						<tbody>
							{#each leg.drift as row (row.start)}
								<tr class:here={ms >= row.start && ms < row.end}>
									<td>
										<button onclick={() => seek(row.start)}>{row.from}</button> →
										<button onclick={() => seek(row.end)}>{row.to}</button>{#if row.check}
											· check{/if}
									</td>
									<td>{row.metres.toFixed(1)} m</td><td>{metric(row.disagreement)}</td><td>
										{metric(row.miss)}
									</td><td>{row.percent === undefined ? '—' : row.percent.toFixed(2) + '%'}</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
				{#if leg.residuals.length}
					<div class="residuals">
						<b>After fit</b>
						{#each leg.residuals as r (r.pick.ms)}
							<button class:held={r.pick.checkOnly} onclick={() => seek(r.pick.ms)}>
								{r.pick.checkOnly ? 'Withheld' : 'Anchor'} · {r.pick.label || stamp(r.pick.ms)} · {metric(
									r.metres
								)}
							</button>
						{/each}
					</div>
				{/if}
				<p>
					Forward/reverse disagreement compares two LiDAR passes through the same data. Map miss
					compares the original displacement with the map picks before adjustment. Withheld picks do
					not constrain the fit. {#if streets}The street names are inferred. Checks include timing
						and lane offsets.{/if} A question mark indicates a possible stop.
				</p>
			</div>
		</div>
	{:else}<p>No usable poses in this range.</p>{/if}
</section>

<style>
	section {
		background: white;
		border: 1px solid #d6e0e9;
		border-radius: 11px;
		padding: 14px;
		margin-bottom: 14px;
		color: #445c72;
		font-size: 12px;
	}
	header,
	.residuals,
	.legend {
		display: flex;
		align-items: center;
		gap: 6px;
		flex-wrap: wrap;
	}
	h2 {
		color: #16334e;
		font-size: 15px;
		font-weight: 650;
		margin-right: 5px;
	}
	.push {
		flex: 1;
	}
	button {
		cursor: pointer;
		font-weight: 600;
		font-size: 12px;
		line-height: 1.35;
	}
	header button,
	.residuals button {
		border: 1px solid #c5d3df;
		border-radius: 6px;
		padding: 5px 9px;
	}
	button.active,
	button:hover,
	.here {
		background: #e5f7f4;
		color: #00635f;
	}
	button:disabled {
		opacity: 0.45;
		cursor: default;
	}
	.grid {
		display: grid;
		grid-template-columns: minmax(200px, 30%) minmax(0, 1fr);
		gap: 16px;
		margin-top: 12px;
	}
	.sketch {
		background: #0c1a28;
		border-radius: 8px;
		align-self: start;
		padding: 10px;
		color: #dae9f8;
		font-size: 11px;
	}
	svg {
		width: 100%;
		max-height: 220px;
	}
	.legend {
		justify-content: space-between;
	}
	.legend span:first-of-type {
		color: #59e2c2;
	}
	.legend span:last-of-type {
		color: #fdba74;
	}
	p {
		margin: 6px 0 8px;
		line-height: 1.5;
	}
	.table-scroll {
		max-height: 235px;
		overflow: auto;
	}
	table {
		width: 100%;
		font-variant-numeric: tabular-nums;
		text-align: right;
		border-collapse: collapse;
		white-space: nowrap;
	}
	th:first-child,
	td:first-child {
		text-align: left;
		white-space: normal;
		min-width: 165px;
		overflow-wrap: anywhere;
	}
	th {
		background: #eff4f9;
		position: sticky;
		top: 0;
	}
	td,
	th {
		padding: 8px;
		border-bottom: 1px solid #dae3eb;
	}
	td button {
		color: #17587e;
	}
	.residuals {
		margin-top: 10px;
	}
	.warn {
		color: #954019;
		background: #fff4d9;
	}
	.held {
		color: #9e2948;
		background: #fff6f8;
	}
	@media (max-width: 970px) {
		.grid {
			grid-template-columns: minmax(0, 1fr);
		}
	}
</style>
