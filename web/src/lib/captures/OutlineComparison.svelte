<script lang="ts">
	import { rms, type PairedCheck } from './outlines';
	import { median } from './crossings';
	import { stamp } from './motion';

	let {
		pairs,
		roadFit,
		ms,
		seek
	}: {
		pairs: PairedCheck[];
		roadFit: boolean;
		ms: number;
		seek: (t: number, group?: string) => void;
	} = $props();
	const inferred = $derived(pairs.some((p) => p.mappedEdges !== undefined));
	const sections = $derived([
		{ title: 'All checks', items: pairs },
		{ title: 'Before park', items: pairs.filter((p) => p.group === 'approach') },
		{ title: 'Sunset', items: pairs.filter((p) => p.group === 'sunset') }
	]);
	const format = (v?: number) => (v === undefined ? '—' : v.toFixed(2));
	const delta = (v: number) =>
		(v > 0.005 ? '+' : '') + (Math.abs(v) <= 0.005 ? '0.00' : v.toFixed(2)) + ' m';
</script>

{#if pairs.length}
	<div class="cards" aria-label="Withheld crossing comparison">
		{#each sections as s (s.title)}
			{#if s.items.length}
				{@const from = s.items.map((p) => p.before)}
				{@const to = s.items.map((p) => p.after)}
				{@const original = s.items.flatMap((p) => (p.crossings === undefined ? [] : [p.crossings]))}
				<div class="metric">
					<span><b>{s.title}</b> · {s.items.length} withheld</span>
					<strong><span>{format(rms(from))}</span> → {format(rms(to))} m <small>RMS</small></strong>
					{#if inferred}
						<span>
							Mapped edges · {format(
								rms(s.items.flatMap((p) => (p.mappedEdges === undefined ? [] : [p.mappedEdges])))
							)} m RMS
						</span>
					{/if}
					<span>Median {format(median(from))} → {format(median(to))} m</span>
					{#if roadFit && original.length === from.length}<span>
							Crossings only · {format(rms(original))} m RMS
						</span>{/if}
				</div>
			{/if}
		{/each}
	</div>
	<details>
		<summary>
			Compare {pairs.length} withheld crossings · {pairs.filter((p) => p.change < -0.005).length} improved
			· {pairs.filter((p) => p.change > 0.005).length} worse · {pairs.filter(
				(p) => Math.abs(p.change) <= 0.005
			).length} within 5 mm · {inferred
				? 'outlines → roads + park model'
				: roadFit
					? 'outlines → outlines + road edges'
					: 'crossings only → with outlines'}
		</summary>
		<div class="scroll">
			<table>
				<thead>
					<tr>
						<th>Jump to scan</th><th>Crossings</th><th>+ Outlines</th>{#if roadFit}<th>
								+ Road edges
							</th>{/if}{#if inferred}<th>+ Park model</th>{/if}<th>Change</th>
					</tr>
				</thead>
				<tbody>
					{#each pairs as row (row.ms)}
						<tr class:here={row.ms === ms}>
							<td><button onclick={() => seek(row.ms)}>{row.label} · {stamp(row.ms)}</button></td>
							{#if roadFit}<td>
									{row.crossings === undefined ? '—' : format(row.crossings) + ' m'}
								</td>{/if}
							<td>{format(row.before)} m</td>
							{#if inferred}<td>{format(row.mappedEdges)} m</td>{/if}<td>{format(row.after)} m</td>
							<td class:worse={row.change > 0.005} class:better={row.change < -0.005}>
								{delta(row.change)}
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
		<p>
			Changes compare the last column of distances with {roadFit ? 'outlines' : 'crossings only'}.
			Negative values mean a smaller miss. RMS gives larger errors more weight. Each check compares
			the sensor with a mapped junction, including lane offset and timing uncertainty.
		</p>
	</details>
{:else}
	<p>No paired checks in this range. Both fits need enough controls on the same leg.</p>
{/if}

<style>
	.cards {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
		gap: 7px;
		margin: 10px 0 7px;
		font-variant-numeric: tabular-nums;
	}
	.metric {
		background: #f1f6f8;
		border-radius: 7px;
		padding: 8px 12px;
		display: grid;
		gap: 2px;
		color: #4b6477;
	}
	.metric b {
		color: #173c58;
	}
	strong {
		font-size: 18px;
		color: #006c61;
	}
	strong span {
		color: #a64909;
	}
	small {
		color: #4b6477;
		font-size: 11px;
	}
	details {
		color: #405e72;
	}
	summary {
		cursor: pointer;
		font-weight: 600;
	}
	.scroll {
		max-height: 270px;
		overflow: auto;
		margin-top: 7px;
	}
	table {
		width: 100%;
		border-collapse: collapse;
		font-variant-numeric: tabular-nums;
		text-align: right;
	}
	th {
		position: sticky;
		top: 0;
		background: #edf3f6;
		color: #183c52;
	}
	td,
	th {
		white-space: nowrap;
		padding: 5px 9px;
		border-bottom: 1px solid #dee8ed;
	}
	td:first-child,
	th:first-child {
		text-align: left;
	}
	button {
		border: 0;
		padding: 2px;
		color: #13599b;
		font-size: inherit;
		background: transparent;
		cursor: pointer;
	}
	button:hover {
		text-decoration: underline;
	}
	tr.here {
		background: #e5f6f2;
	}
	.better {
		font-weight: 650;
		color: #007062;
	}
	.worse {
		font-weight: 650;
		color: #aa2d53;
	}
	@media (max-width: 620px) {
		.cards {
			grid-template-columns: 1fr 1fr;
		}
		.metric:first-child {
			grid-column: 1/-1;
		}
		strong {
			font-size: 14px;
		}
		.metric {
			padding: 7px;
		}
	}
</style>
