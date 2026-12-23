<script lang="ts">
	import PassComparison from './PassComparison.svelte';
	import type { Survey } from './pass-comparison.js';
	import CityCoverageMap from './CityCoverageMap.svelte';
	import { sourceName, type Atlas } from './city-coverage.js';
	import {
		surveyOptions,
		shorterPass,
		planPasses,
		categories,
		type Street,
		type Proposal
	} from './pass-planner.js';

	let { atlas }: { atlas: Atlas } = $props();
	const routes = $derived(surveyOptions(atlas));
	let comparing = $state(false);
	let include = $state(false);
	let choices = $state<Partial<Record<Street, number>>>({});
	let active = $state<Street>('Gough');
	let chosen = $state('');

	const passes = $derived(
		routes.flatMap(({ street, choices: options }) => {
			const pass = options[choices[street] ?? 0]?.pass;
			return pass ? [pass] : [];
		})
	);
	const plan = $derived(planPasses(atlas, passes, include));
	const shortcut = $derived(shorterPass(atlas, routes, passes, include, plan));
	const { baseline, after, steps } = $derived(plan);
	const focus = $derived(steps.find((s) => s.pass.street === active) ?? steps[0]);
	const point = $derived(focus?.targets.find((t) => t.id === chosen));
	const distance = (m: number) => (m / 1000).toFixed(2) + ' km';
	const first = $derived(steps.reduce((sum, s) => sum + s.gains.first, 0));
	const length = $derived(passes.reduce((sum, s) => sum + s.metres, 0));
	const conditional = $derived(atlas.visits.filter((v) => v.conditional).length);
	const mapPlan = $derived(focus ? { steps, active: focus.pass.street, pick } : undefined);

	function pick(street: Street, id = '') {
		active = street;
		chosen = id;
	}
	function choose(street: Street, index: number) {
		choices[street] = index;
		pick(street);
	}
	function reset() {
		choices = {};
		include = false;
		pick('Gough');
	}
	function solo(pass: Proposal) {
		return plan.solo.find((p) => p.pass.street === pass.street)?.gains.second;
	}
	function restore(survey: Survey) {
		include = survey.include;
		choices = Object.fromEntries(
			routes.map((route) => [
				route.street,
				route.choices.findIndex((c) =>
					survey.passes.some((p) => p.street === route.street && p.extent === c.extent)
				)
			])
		);
		chosen = '';
	}
</script>

{#if comparing}
	<PassComparison {atlas} {passes} {include} {restore} close={() => (comparing = false)} />
{:else}
	<section aria-label="Choose survey corridors" class="controls panel">
		{#each routes as route (route.street)}
			{@const index = choices[route.street] ?? 0}
			<label>
				{route.street}
				<select
					aria-label={route.street + ' extent'}
					value={index}
					onchange={(e) => choose(route.street, Number(e.currentTarget.value))}
				>
					{#each route.choices as option, i (option.extent)}
						<option value={i}>{option.extent}{option.issue ? ' (unavailable)' : ''}</option>
					{/each}
					<option value={-1}>Skip this pass</option>
				</select>
				{#if route.choices[index]?.issue}<span role="status">
						{route.choices[index].issue}
					</span>{/if}
			</label>
		{/each}
		<button onclick={reset}>Reset plan</button>
		<button class="compare" disabled={!focus} onclick={() => (comparing = true)}>
			Planned vs actual →
		</button>
		<div class="policy">
			{#if conditional}
				<label>
					<input type="checkbox" bind:checked={include} /> Count conditional visits ({conditional})
				</label>
			{/if}
			<span>Full audit · One new source per pass · Coverage estimates only</span>
		</div>
	</section>
	{#if focus}
		<section aria-label="Projected coverage" class="panel summary" aria-live="polite">
			<div>
				Nodes with 2+ sources
				<strong>
					{baseline.repeat} → {after.repeat} <em>+{after.repeat - baseline.repeat}</em>
				</strong>
			</div>
			<div>
				Nodes with 1+ source
				<strong>
					{baseline.covered} → {after.covered} <em>+{after.covered - baseline.covered}</em>
				</strong>
			</div>
			<div>New to this audit<strong>+{first}</strong></div>
			<div>Survey length<strong>≈ {distance(length)}</strong></div>
		</section>
		{#if shortcut && after.repeat > baseline.repeat}
			{@const alt = shortcut}
			<div class="shortcut panel">
				<p>
					<b>Same repeat targets, {distance(alt.saved)} shorter.</b>
					{alt.street} · {alt.extent}
					{#if alt.fewer}
						· {alt.fewer} fewer nodes reached{/if}
				</p>
				<button onclick={() => choose(alt.street, alt.index)}> Use shorter pass </button>
			</div>
		{/if}
		<div class="layout">
			<section class="panel">
				<div class="title">
					<h2>Suggested order</h2>
					<span>Gain after earlier passes</span>
				</div>
				{#each steps as step, i (step.pass.street)}
					{@const street = step.pass.street}
					<button
						class="pass"
						aria-pressed={street === focus.pass.street}
						onclick={() => pick(street)}
					>
						<span class="number">{i + 1}</span>
						<span>
							<b>{street} <small>· {distance(step.pass.metres)}</small></b>
							<span class="extent">{step.pass.extent}</span>
						</span>
						<span class="gain"><b>+{step.gains.second}</b> newly paired</span>
						<span class="breakdown">
							<span>+{step.gains.first} first visits</span>
							<span>{step.gains.conditional} conditional only</span>
							<span>{step.gains.again} already 2+</span>
						</span>
						<span class="bar">
							{#each step.targets as t (t.id)}
								<i style:background={categories[t.gain].color}></i>
							{/each}
						</span>
						<span class="foot">
							Solo +{solo(step.pass)} · Prior wall matches {step.wallTargets} · Kerb leads {step.kerbTargets}
						</span>
					</button>
				{/each}
			</section>
			<section class="panel map">
				<CityCoverageMap
					{atlas}
					stops={[]}
					visits={[]}
					selected={point?.id ?? ''}
					links={false}
					gaps={false}
					select={(id) => (chosen = id)}
					plan={mapPlan}
				/>
				<div class="legend">
					{#each Object.values(categories) as category (category.label)}
						<span><i style:background={category.color}></i>{category.label}</span>
					{/each}
				</div>
			</section>
		</div>
		<section class="panel detail">
			<div class="title">
				<h2>{focus.pass.street} · {focus.targets.length} crossings</h2>
				<span>Choose a crossing to locate it on the map</span>
			</div>
			{#if point}
				<p aria-live="polite">
					<b>{atlas.nodes[point.id].name}</b> · {categories[point.gain].label} · {point.before} → {point.before +
						1} sources
				</p>
			{/if}
			<div class="scroll">
				<table>
					<thead>
						<tr>
							<th>Crossing</th><th>Audit sources counted</th><th>Earlier pass</th><th>
								Sources
							</th><th> Opportunity </th><th>Prior evidence</th>
						</tr>
					</thead>
					<tbody>
						{#each focus.targets as t (t.id)}
							<tr class:selected={point?.id === t.id}>
								<td>
									<button onclick={() => pick(focus.pass.street, t.id)}>
										{atlas.nodes[t.id].name}
									</button>
								</td>
								<td>{t.sources.map(sourceName).join(', ') || '—'}</td>
								<td>{t.prior.join(', ') || '—'}</td>
								<td>{t.before} → {t.before + 1}</td>
								<td>
									<i style:background={categories[t.gain].color}></i>{categories[t.gain].label}
								</td>
								<td>
									{t.kerb
										? 'Kerb lead'
										: t.walls
											? 'Wall agreement'
											: t.sources.length
												? 'Unconfirmed'
												: '—'}
								</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		</section>
	{:else}
		<p role="status">
			Select an available corridor. Each pass needs all named crossings and a street line between
			each pair.
		</p>
	{/if}
	<section class="notes">
		<h2>What the gains mean</h2>
		<p>
			Each proposed pass assumes a usable observation at every listed crossing. The order maximises
			newly paired nodes at each step. Ties favour existing kerb leads, then wall matches and then
			shorter distance. Multiple visits from one audit source count once.
		</p>
		<p>
			Conditional visits depend on the Union–Fillmore start. Excluding them leaves those crossings
			separate from first visits. A shared node can gain its second source only once. The map
			colours shared nodes for the selected pass.
		</p>
		<p>
			Distances follow the junctions and exclude transfers. These are survey corridors. Check access
			and direction separately. Additional sources give a chance to test agreement. They do not
			establish independent captures, wall coverage, positional accuracy or successful localisation.
		</p>
	</section>
{/if}

<style>
	.controls .compare {
		background: #15665f;
		color: white;
		font-weight: 600;
	}
	.panel {
		border: 1px solid var(--edge);
		border-radius: 0.65rem;
		overflow: hidden;
		min-width: 0;
	}
	.shortcut {
		display: flex;
		gap: 0.7rem;
		align-items: center;
		justify-content: space-between;
		flex-wrap: wrap;
		background: color-mix(in srgb, #22c9b4 6%, transparent);
		padding: 0.65rem 1rem;
		font-size: 0.85rem;
	}
	.shortcut button {
		background: #15665f;
		color: white;
		border-radius: 0.42rem;
		padding: 0.4rem 0.7rem;
		font-weight: 600;
	}
	.controls {
		display: flex;
		flex-wrap: wrap;
		align-items: end;
		gap: 0.7rem 1rem;
		padding: 1rem;
	}
	.controls > label {
		flex: 1 1 12rem;
		display: grid;
		gap: 0.3rem;
		font-weight: 600;
		min-width: 0;
	}
	select,
	button {
		cursor: pointer;
		font: inherit;
	}
	select,
	.controls button {
		background: transparent;
		border: 1px solid var(--edge);
		border-radius: 0.4rem;
		padding: 0.5rem;
		font-size: 0.8rem;
		font-weight: 500;
		min-width: 0;
	}
	option {
		background: Canvas;
		color: CanvasText;
	}
	.policy,
	.title,
	.legend,
	.breakdown {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.4rem 0.85rem;
	}
	.policy,
	.title {
		justify-content: space-between;
		font-size: 0.8rem;
	}
	.policy {
		width: 100%;
	}
	.policy label {
		cursor: pointer;
	}
	.policy span,
	.title span,
	.foot,
	.extent,
	.notes p,
	small {
		opacity: 0.76;
	}
	.summary {
		display: grid;
		grid-template-columns: repeat(4, 1fr);
		font-size: 0.8rem;
	}
	.summary div {
		padding: 0.75rem 1rem;
		border-right: 1px solid var(--edge);
	}
	.summary div:last-child {
		border-right: none;
	}
	strong {
		display: block;
		font-size: 1.4rem;
		font-weight: 620;
		letter-spacing: -0.03em;
		font-variant-numeric: tabular-nums;
	}
	em {
		display: inline-block;
		font-size: 0.85rem;
		vertical-align: middle;
		background: #b5f1e6;
		color: #0b504b;
		border-radius: 2rem;
		padding: 0.1rem 0.5rem;
		font-style: normal;
	}
	.layout {
		display: grid;
		grid-template-columns: minmax(21rem, 36%) minmax(0, 1fr);
		gap: 1rem;
		align-items: start;
	}
	.title {
		padding: 1rem;
	}
	h2 {
		font-size: 1rem;
		font-weight: 650;
		letter-spacing: -0.02em;
	}
	.pass {
		display: grid;
		grid-template-columns: auto 1fr auto;
		align-items: center;
		gap: 0.55rem 0.8rem;
		text-align: left;
		width: 100%;
		border-top: 1px solid var(--edge);
		padding: 1rem;
	}
	button:hover {
		background: var(--soft);
	}
	button:focus-visible {
		outline: 2px solid currentColor;
		outline-offset: -3px;
	}
	.pass[aria-pressed='true'],
	.selected {
		background: color-mix(in srgb, #22c9b4 9%, transparent);
		box-shadow: inset 4px 0 #1b9d89;
	}
	.pass b {
		display: block;
		font-size: 1.04rem;
	}
	.number {
		font-size: 1.1rem;
		font-weight: 600;
		background: var(--soft);
		border: 1px solid var(--edge);
		border-radius: 50%;
		width: 2rem;
		line-height: 1.9rem;
		text-align: center;
	}
	.extent,
	.gain,
	.foot,
	.breakdown,
	.legend {
		font-size: 0.75rem;
	}
	.extent {
		display: block;
		margin-top: 0.18rem;
	}
	.gain {
		text-align: right;
	}
	.gain b {
		font-size: 1.4rem;
		line-height: 1.1;
	}
	.breakdown,
	.foot,
	.bar {
		grid-column: 1/-1;
	}
	.bar {
		display: flex;
		gap: 3px;
		height: 0.55rem;
	}
	.bar i {
		flex: 1;
		border-radius: 2px;
	}
	.foot {
		line-height: 1.45;
	}
	.legend {
		padding: 0.8rem;
	}
	.legend i,
	td i {
		display: inline-block;
		width: 0.68rem;
		height: 0.68rem;
		margin-right: 0.32rem;
		border-radius: 50%;
		border: 1px solid #0002;
	}
	.detail p {
		padding: 0 1rem 0.65rem;
	}
	.scroll {
		overflow: auto;
		max-height: 23rem;
	}
	table {
		width: 100%;
		font-size: 0.8rem;
		text-align: left;
	}
	th,
	td {
		padding: 0.55rem 0.8rem;
		border-top: 1px solid var(--edge);
	}
	td button {
		text-decoration: underline;
		text-underline-offset: 3px;
		text-align: left;
	}
	th {
		background: var(--soft);
	}
	.notes {
		font-size: 0.82rem;
		line-height: 1.55;
		max-width: 110ch;
	}
	.notes p {
		margin: 0.4rem 0;
	}
	@media (max-width: 1050px) {
		.layout {
			grid-template-columns: minmax(0, 1fr);
		}
		.summary {
			grid-template-columns: repeat(2, 1fr);
		}
	}
	@media (max-width: 550px) {
		.pass {
			padding: 0.8rem;
			gap: 0.5rem;
		}
		.summary div {
			padding: 0.6rem;
		}
		.controls > label {
			flex-basis: 100%;
		}
		strong {
			font-size: 1.1rem;
		}
	}
</style>
