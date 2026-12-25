<script lang="ts">
	import type { Atlas } from './city-coverage.js';
	import type { Proposal, Street } from './pass-planner.js';
	import {
		comparePasses,
		readComparisonFile,
		readFollowUp,
		restoreSurvey,
		saveSurvey,
		sources,
		type Goals,
		type Survey,
		type Assignment
	} from './pass-comparison.js';
	import { measurementTemplate, readOutcomes, heightEdges } from './pass-outcomes.js';
	import { bandLabel } from './route-debug.js';

	let {
		atlas,
		passes,
		include,
		restore,
		close
	}: {
		atlas: Atlas;
		passes: Proposal[];
		include: boolean;
		restore: (survey: Survey) => void;
		close: () => void;
	} = $props();
	let goals = $state<Goals>({});
	const survey = $derived({ passes, include, goals });
	let follow = $state.raw<ReturnType<typeof readFollowUp>>();
	let replay = $state('');
	let links = $state<Assignment[]>([]);
	let results = $state.raw<ReturnType<typeof readOutcomes>>();
	let error = $state('');
	let busy = $state(false);
	let planFile: HTMLInputElement, auditFile: HTMLInputElement, evalFile: HTMLInputElement;
	const comparison = $derived(comparePasses(atlas, survey, follow?.later, links, replay));
	const { plan, steps, after } = $derived(comparison);
	const available = $derived(
		(replay ? [replay] : (follow?.fresh ?? [])).filter(
			(s) => !links.some((link) => link.source === s)
		)
	);
	const assigned = $derived(links.length > 0);
	const historical = $derived(sources(atlas));
	const invalidGoals = $derived(
		Object.entries(goals).some(
			([key, value]) =>
				value !== undefined &&
				(!Number.isFinite(value) || value < 0 || (key !== 'reduction_cm' && value > 100))
		)
	);

	function clear() {
		links = [];
		results = undefined;
		error = '';
		follow = undefined;
		replay = '';
	}
	function link(street: Street, source: string) {
		results = undefined;
		error = '';
		if (source) links.push({ street, source });
		else links = links.filter((l) => l.street !== street);
	}
	async function load(input: HTMLInputElement) {
		const file = input.files?.[0];
		input.value = '';
		if (!file || busy) return;
		busy = true;
		error = '';
		try {
			const data = await readComparisonFile(
				file,
				input === evalFile ? () => (results = undefined) : undefined
			);
			if (input === planFile) {
				const restored = restoreSurvey(atlas, data);
				clear();
				goals = restored.goals;
				restore(restored);
			} else if (input === auditFile) {
				const next = readFollowUp(atlas, data);
				clear();
				follow = next;
			} else if (follow) {
				results = readOutcomes(data, atlas, follow.later, survey, links);
			}
		} catch (e) {
			error =
				e instanceof Error && !(e instanceof SyntaxError)
					? e.message
					: 'Could not read the JSON file.';
		} finally {
			busy = false;
		}
	}
	function download(name: string, data: unknown) {
		const a = document.createElement('a');
		a.href = URL.createObjectURL(
			new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
		);
		a.download = name + '.json';
		a.click();
		setTimeout(() => URL.revokeObjectURL(a.href), 1000);
	}
	function format(n: number) {
		if (n !== 0 && Math.abs(n) < 0.005) return n.toExponential(1);
		return n.toLocaleString('en', { maximumFractionDigits: 2 });
	}
	type Metric = { before: number; after: number; note: string };
</script>

{#snippet metric(name: string, value: Metric | undefined, goal?: number, lower = false)}
	{@const unit = lower ? ' cm' : ' pp'}
	{@const delta = value ? value.after - value.before : 0}
	{@const gain = lower ? -delta : delta}
	<div class="metric">
		<h4>{name}</h4>
		{#if value}
			<strong>{format(value.before)} → {format(value.after)}{lower ? ' cm' : '%'}</strong>
			<span class="delta" class:good={gain > 0} class:bad={gain < 0}>
				{delta > 0 ? '+' : ''}{format(delta)}{unit} · {gain > 0
					? 'Improved'
					: gain < 0
						? 'Regressed'
						: 'Unchanged'}
			</span>
			<small>{value.note}</small>
		{:else}
			<strong class="empty">Unmeasured</strong>
		{/if}
		{#if goal !== undefined}
			<small>
				Target {lower ? '−' : '+'}{format(goal)}{unit}{value
					? gain + 1e-9 >= goal
						? ' · Met'
						: ' · Below target'
					: ''}
			</small>
		{/if}
	</div>
{/snippet}

<fieldset class="panel setup" disabled={busy}>
	<div class="row">
		<div>
			<h2>Planned vs actual</h2>
			<p>
				Baseline {atlas.audit_sha256.slice(0, 10)} · Conditional visits {include
					? 'included'
					: 'excluded'}
			</p>
		</div>
		<button onclick={close}>Return to planner</button>
	</div>
	<input
		hidden
		type="file"
		accept=".json"
		aria-label="Choose saved plan"
		bind:this={planFile}
		onchange={() => load(planFile)}
	/>
	<input
		hidden
		type="file"
		accept=".json"
		aria-label="Choose later audit"
		bind:this={auditFile}
		onchange={() => load(auditFile)}
	/>
	<input
		hidden
		type="file"
		accept=".json"
		aria-label="Choose evaluations"
		bind:this={evalFile}
		onchange={() => load(evalFile)}
	/>
	{#if !follow && !replay}
		<p>
			Save the plan before surveying. To resume, open the same baseline and restore your plan here.
		</p>
		<details>
			<summary>Optional improvement targets for each pass</summary>
			<p>
				Set a minimum gain for each measure. Leave unknowns blank. The planner estimates crossing
				counts only.
			</p>
			<div class="tools">
				<label>
					Lower position error (cm)<input
						type="number"
						min="0"
						step="any"
						bind:value={goals.reduction_cm}
					/>
				</label>
				<label>
					More façade coverage (pp)<input
						type="number"
						min="0"
						max="100"
						step="any"
						bind:value={goals.coverage_pp}
					/>
				</label>
				<label>
					More offline successes (pp)<input
						type="number"
						min="0"
						max="100"
						step="any"
						bind:value={goals.localisation_pp}
					/>
				</label>
			</div>
			{#if invalidGoals}<p role="alert">
					Use non-negative gains and at most 100 percentage points.
				</p>{/if}
		</details>
		<div class="tools">
			<button class="primary" disabled={invalidGoals} onclick={() => auditFile.click()}>
				Open later audit
			</button>
			<button
				disabled={invalidGoals}
				onclick={() => download('pass-plan', saveSurvey(atlas, survey))}
			>
				Save plan
			</button>
			<button onclick={() => planFile.click()}>Restore plan</button>
			<label>
				<select
					aria-label="Replay an existing source"
					disabled={invalidGoals}
					value=""
					onchange={(e) => (replay = e.currentTarget.value)}
				>
					<option value="">Replay an existing source…</option>
					{#each historical as source (source)}<option value={source}>{source}</option>{/each}
				</select>
			</label>
		</div>
	{:else}
		<div class="row">
			{#if replay}
				<b>Historical replay · {replay} removed from baseline</b>
			{:else if follow}
				<b>
					Later audit {follow.later.audit_sha256.slice(0, 10)} · {available.length} unassigned sources
				</b>
			{/if}
			<button onclick={clear}>Clear comparison</button>
		</div>
		<p>
			{replay
				? 'This tests the plan against a past source. No new capture or quality claim.'
				: 'Match sources in capture order. Changing a match clears the evaluations.'} Each source counts
			once. Only planned crossings contribute.
		</p>
		{#if follow && assigned}
			{@const later = follow.later}
			<div class="tools">
				<button class="primary" onclick={() => evalFile.click()}>Open evaluations</button>
				<button
					onclick={() =>
						download('pass-outcomes', measurementTemplate(atlas, later, survey, links))}
				>
					Save evaluation template
				</button>
				{#if results}<b>Evaluations loaded</b>{/if}
			</div>
			<details>
				<summary>What goes in the evaluation file?</summary>
				<p>
					Fill the template from independent before and after tests. Keep the capture order. Give
					each map its SHA-256 digest and carry the previous after map into the next pass. Leave
					unavailable measures as <code>null</code>.
				</p>
				<p>
					Registration and offline tests each need a <code>held_out_source</code> and
					<code>pairs</code>
					with a unique <code>id</code>, <code>before_m</code> and <code>after_m</code>. Use
					horizontal error in metres. For offline fixes add <code>radius_m</code> and record each
					failed fix as <code>null</code>.
				</p>
				<p>
					For façades, use <code>mask_sha256</code>, <code>height_datum</code> of mapped-ground,
					<code>cell_m</code>
					of 0.5 and <code>edges_m</code> of [{heightEdges.join(', ')}]. Supply eight
					<code>bands</code>
					with <code>eligible_m2</code>, <code>before_m2</code> and <code>after_m2</code>.
				</p>
			</details>
		{/if}
	{/if}
	{#if error}<p role="alert">{error} Current comparison retained.</p>{/if}
</fieldset>
<section class="panel summary" aria-label="Comparison totals" aria-live="polite">
	<div>Matched passes<strong>{links.length} / {steps.length}</strong></div>
	<div>Paired nodes at start<strong>{plan.baseline.repeat}</strong></div>
	<div>
		Planned pairs<strong>
			{plan.after.repeat} <small>+{plan.after.repeat - plan.baseline.repeat}</small>
		</strong>
	</div>
	<div>
		{replay ? 'Replay' : 'Actual'} pairs so far<strong>
			{assigned ? after.repeat : '—'}
			{#if assigned}<small>+{after.repeat - plan.baseline.repeat}</small>{/if}
		</strong>
	</div>
</section>
{#each steps as step, i (step.pass.street)}
	{@const { pass, observed } = step}
	{@const measured = results?.get(pass.street)}
	<section class="panel pass" aria-label={pass.street + ' comparison'}>
		<div class="row heading">
			<div>
				<h3>{i + 1} · {pass.street}</h3>
				<p>{pass.extent}</p>
			</div>
			{#if observed}
				<div class="tools">
					<b>{replay ? 'Replay' : 'Capture ' + observed.order} · {observed.source}</b>
					<button disabled={busy} onclick={() => link(pass.street, '')}>Unlink</button>
				</div>
			{:else if follow || replay}
				<select
					aria-label={'Match ' + pass.street}
					disabled={!available.length || busy}
					value=""
					onchange={(e) => link(pass.street, e.currentTarget.value)}
				>
					<option value="">Choose source…</option>
					{#each available as source (source)}<option value={source}>{source}</option>{/each}
				</select>
			{:else}
				<span>Awaiting capture</span>
			{/if}
		</div>
		<div class="reach">
			<div>
				<b>{observed?.hit.size ?? '—'} / {step.targets.length} crossings</b>
				<progress
					max={step.targets.length}
					value={observed?.hit.size ?? 0}
					aria-label="Planned crossings reached"
				></progress>
			</div>
			<div>
				New pairs <b>
					+{step.gains.second} planned · {observed ? '+' + observed.actual.gains.second : '—'}
					{replay ? 'replay' : 'actual'}
				</b>
			</div>
			<div>
				First visits <b>
					+{step.gains.first} planned · {observed ? '+' + observed.actual.gains.first : '—'}
					{replay ? 'replay' : 'actual'}
				</b>
			</div>
		</div>
		<div class="metrics">
			{@render metric('Registration · p95 error', measured?.registration, goals.reduction_cm, true)}
			{@render metric('Façade coverage', measured?.facade?.overall, goals.coverage_pp)}
			{@render metric('Offline localisation', measured?.offline, goals.localisation_pp)}
		</div>
		{#if measured?.facade}
			<details>
				<summary>Façade coverage by height · 50 cm grid</summary>
				<div class="bands">
					{#each measured.facade.bands as band, j (j)}
						{#if band}
							{@render metric(bandLabel(heightEdges, j), band)}
						{:else}<div>{bandLabel(heightEdges, j)} · No eligible area</div>{/if}
					{/each}
				</div>
			</details>
		{/if}
		{#if observed}
			<details>
				<summary>
					Missed {step.targets.length - observed.hit.size} · Wall agreements {observed.walls}
					· {observed.kerbs} kerb leads
				</summary>
				<p>
					Excluded visits · {observed.outside} outside the extent · {observed.excluded} conditional inside
					it
				</p>
				<ul>
					{#each step.targets as target (target.id)}
						{@const actual = observed.actual.targets.find((t) => t.id === target.id)}
						<li>
							<span>{atlas.nodes[target.id].name}</span>
							<b>{actual ? actual.before + ' → ' + (actual.before + 1) + ' sources' : 'Missed'}</b>
						</li>
					{/each}
				</ul>
			</details>
		{/if}
	</section>
{/each}
<section class="notes">
	<h3>Reading a change</h3>
	<p>
		Each new pair needs two distinct audit sources. A visit or a wall match alone cannot measure map
		quality. Evaluations compare consecutive maps against the same controls. The reviewer must
		verify independence and map provenance.
	</p>
	<p>
		Lower 95th percentile horizontal error is better. Façade coverage uses supported area over the
		same eligible wall mask. Offline success counts held-out attempts within the stated radius,
		including failed fixes in the denominator. Changes in shares use percentage points (pp).
	</p>
	<p>All files stay local. Returning to the planner clears the comparison.</p>
</section>

<style>
	.panel {
		border: 1px solid var(--edge);
		border-radius: 0.65rem;
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.setup,
	.heading,
	.reach,
	.metrics,
	.bands,
	.summary,
	.tools,
	.row {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 0.75rem;
	}
	.setup {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		padding: 1rem;
	}
	.setup details {
		padding: 0;
	}
	.row {
		justify-content: space-between;
	}
	.heading,
	details,
	.reach {
		padding: 0.8rem 1rem;
	}
	.heading,
	.metrics,
	.pass details {
		border-top: 1px solid var(--edge);
	}
	.heading {
		border-top: 0;
		background: var(--soft);
	}
	.summary,
	.metrics,
	.bands,
	.reach {
		display: grid;
		align-items: start;
	}
	.metrics,
	.reach {
		grid-template-columns: repeat(3, minmax(0, 1fr));
	}
	.summary,
	.bands {
		grid-template-columns: repeat(4, minmax(0, 1fr));
	}
	.summary,
	.metrics,
	.bands {
		padding: 1rem;
	}
	.summary {
		background: color-mix(in srgb, #22c9b4 9%, transparent);
	}
	.bands {
		padding: 1rem 0 0;
	}
	.metric {
		display: grid;
		justify-items: start;
		gap: 0.35rem;
		min-width: 0;
	}
	.reach,
	.metric,
	.summary,
	.notes,
	p,
	label {
		font-size: 0.82rem;
	}
	h2,
	h3,
	h4,
	b,
	summary {
		font-weight: 620;
	}
	h2 {
		font-size: 1.3rem;
	}
	h3 {
		font-size: 1rem;
	}
	strong {
		font-weight: 650;
		font-size: 1.25rem;
		letter-spacing: -0.02em;
		font-variant-numeric: tabular-nums;
	}
	strong,
	small,
	.reach b {
		display: block;
	}
	.summary small {
		font-size: 0.9rem;
		display: inline;
	}
	small,
	p {
		opacity: 0.8;
	}
	.empty {
		font-size: 1rem;
		opacity: 0.7;
		font-weight: 450;
	}
	button,
	select,
	input {
		border: 1px solid var(--edge);
		border-radius: 0.42rem;
		padding: 0.5rem 0.75rem;
		background: transparent;
		font-size: 0.83rem;
		min-width: 0;
		max-width: 100%;
	}
	label {
		display: grid;
		gap: 0.3rem;
		min-width: 0;
	}
	select,
	button,
	summary {
		cursor: pointer;
	}
	button:hover {
		background: var(--soft);
	}
	option {
		background: Canvas;
		color: CanvasText;
	}
	button.primary,
	button.primary:hover {
		background: #15665f;
		color: white;
		font-weight: 600;
	}
	button:disabled,
	select:disabled {
		opacity: 0.6;
		cursor: default;
	}
	.delta {
		padding: 0.15rem 0.45rem;
		border-radius: 0.35rem;
		font-weight: 600;
		background: var(--soft);
	}
	.good {
		background: #b5f1e6;
		color: #0b504b;
	}
	.bad {
		background: #ffe1ce;
		color: #852d0c;
	}
	[role='alert'] {
		font-weight: 600;
	}
	progress {
		display: block;
		height: 0.6rem;
		width: 100%;
		margin-top: 0.3rem;
		accent-color: #198576;
	}
	li {
		display: flex;
		justify-content: space-between;
		gap: 1rem;
		padding: 0.4rem 0;
		border-top: 1px solid var(--edge);
		font-size: 0.8rem;
	}
	li b {
		white-space: nowrap;
	}
	details p,
	.notes p {
		margin: 0.45rem 0;
	}
	.notes {
		max-width: 110ch;
		line-height: 1.55;
	}
	@media (max-width: 850px) {
		.bands,
		.summary {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
		.metrics,
		.reach {
			grid-template-columns: 1fr;
		}
		.reach b {
			display: inline;
		}
		.metric {
			grid-template-columns: 1fr auto;
		}
		.metric small,
		.metric .delta {
			grid-column: 1/-1;
		}
		strong {
			font-size: 1.07rem;
		}
	}
	@media (max-width: 550px) {
		.bands {
			grid-template-columns: 1fr;
		}
		.metric {
			grid-template-columns: 1fr;
			gap: 0.15rem;
		}
	}
</style>
