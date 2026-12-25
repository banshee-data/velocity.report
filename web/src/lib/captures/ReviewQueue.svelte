<script lang="ts">
	import type { Clock, Gap } from './motionSource';
	import type { Anchor, Activity, Span } from './motion';
	import type { RouteLeg } from './routeFit';
	import { triage } from './triage';
	let {
		span,
		gaps,
		data,
		legs,
		unmatched,
		clock,
		jump
	}: {
		span: Span;
		gaps: Gap[];
		data: Activity[];
		legs: RouteLeg[];
		unmatched: Anchor[];
		clock: Clock;
		jump: (ms: number) => void;
	} = $props();
	const flags = $derived(triage(legs, unmatched, span, clock, gaps, data));
</script>

<details>
	<summary>
		Review queue · {flags.evidence.length} evidence flags · {flags.drift.length} withheld checks · {flags
			.timing.length} timing flags in view
	</summary>
	<div class="groups">
		{#each [{ name: 'Control evidence', items: flags.evidence }, { name: 'Largest misses first', items: flags.drift }, { name: 'Packet timing', items: flags.timing }] as group (group.name)}
			<section>
				<h3>{group.name}</h3>
				{#each group.items as item, i (i)}
					<button onclick={() => jump(item.ms)}>
						<b>{item.label}</b><span>{(item.ms / 1000).toFixed(3)} s</span><small>
							{item.reason}
						</small>
					</button>
				{:else}<p>No entries in range</p>{/each}
			</section>
		{/each}
	</div>
	<p>
		Select a flag to see the source scan. Times use the selected clock. Receipt intervals describe
		transport. Only the 128 largest timing anomalies are listed. A withheld map check cannot verify
		an endpoint on its own.
	</p>
</details>

<style>
	details {
		font-size: 12px;
		margin: 8px 0;
	}
	summary {
		cursor: pointer;
		color: #194f72;
		font-weight: 650;
	}
	.groups {
		display: grid;
		gap: 12px;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 245px), 1fr));
		margin-top: 8px;
	}
	section {
		overflow: auto;
		max-height: 230px;
		background: #f4f8fa;
		border-radius: 6px;
	}
	h3 {
		padding: 7px;
		font-weight: 650;
		position: sticky;
		top: 0;
		background: #e3eef4;
		color: #244960;
	}
	button {
		display: grid;
		width: 100%;
		grid-template-columns: 1fr auto;
		text-align: left;
		padding: 6px 8px;
		border-bottom: 1px solid #d4e2ea;
		color: #144873;
		cursor: pointer;
		gap: 2px;
	}
	button:hover {
		background: #d8f0ed;
	}
	small {
		grid-column: 1/-1;
		font-size: 11px;
		color: #456072;
	}
	p {
		color: #4f6370;
		padding: 5px;
	}
</style>
