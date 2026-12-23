<script lang="ts">
	import { resolve } from '$app/paths';
	import PassPlanner from '#lib/slam/PassPlanner.svelte';
	import CityCoverageMap from '#lib/slam/CityCoverageMap.svelte';
	import {
		byNode,
		evidence,
		level,
		readAtlas,
		selectVisits,
		sourceName,
		type Atlas,
		type Scope
	} from '#lib/slam/city-coverage.js';

	let input: HTMLInputElement;
	let atlas = $state.raw<Atlas>();
	let fileName = $state('');
	let error = $state('');
	let busy = $state(false);
	let planning = $state(false);
	let conditional = $state(true);
	let links = $state(true);
	let gaps = $state(false);
	let source = $state('');
	let scope = $state<Scope>('all');
	let query = $state('');
	let chosen = $state('');
	let page = $state(0);
	const pageSize = 12;
	const sources = $derived([...new Set(atlas?.visits.map((v) => v.source))]);
	const visits = $derived(selectVisits(atlas?.visits ?? [], source, conditional, scope));
	const stops = $derived(atlas ? byNode(atlas, visits) : []);
	const known = $derived(new Set(atlas?.visits.map((v) => v.node)));
	const candidates = $derived.by(() => {
		const words = query.trim().toLowerCase().split(/\s+/);
		return stops.filter((s) => words.every((w) => (s.name + ' ' + s.id).toLowerCase().includes(w)));
	});
	const selected = $derived(chosen || candidates[0]?.id || '');
	const focus = $derived(atlas?.nodes[selected]);
	const rows = $derived(visits.filter((v) => v.node === selected));
	const provisional = $derived(atlas?.visits.filter((v) => v.conditional).length ?? 0);

	function resetSelection() {
		chosen = '';
		page = 0;
	}
	function resetFilters() {
		scope = 'all';
		source = '';
		query = '';
		conditional = true;
		gaps = false;
		links = true;
		resetSelection();
	}
	async function load() {
		const file = input.files?.[0];
		input.value = '';
		if (!file || busy) return;
		busy = true;
		error = '';
		try {
			if (file.size > 32 * 1024 * 1024) throw new Error('Choose a review file up to 32 MiB.');
			const next = readAtlas(JSON.parse(await file.text()));
			resetFilters();
			fileName = file.name;
			atlas = next;
		} catch (e) {
			error =
				e instanceof SyntaxError
					? 'Could not read the coverage JSON.'
					: e instanceof Error
						? e.message
						: 'Could not open the file.';
		} finally {
			busy = false;
		}
	}
</script>

<svelte:head><title>Citywide coverage · velocity.report</title></svelte:head>

<main id="main-content" class="shell">
	<header>
		<div>
			<a href={resolve('/lidar/slam')}>← SLAM route debug</a>
			<h1>{planning ? 'Next pass planner' : 'Citywide coverage'}</h1>
			<p>
				San Francisco · Private review · {planning
					? 'Local files only'
					: 'Offline localisation untested'}
			</p>
		</div>
		<input
			hidden
			type="file"
			accept=".json,application/json"
			aria-label="Choose coverage JSON"
			bind:this={input}
			onchange={load}
		/>
		<div class="actions">
			{#if atlas}
				<button class="primary" onclick={() => (planning = !planning)}>
					{planning ? 'Back to coverage' : 'Plan next passes'}
				</button>
			{/if}
			<button class:primary={!atlas} disabled={busy} onclick={() => input.click()}>
				{busy ? 'Opening…' : atlas ? 'Change file' : 'Open coverage file'}
			</button>
		</div>
	</header>
	{#if error}<p class="error" role="alert">
			{error}
			{atlas ? 'Still showing ' + fileName + '.' : ''}
		</p>{/if}
	{#if !atlas}
		<section class="empty panel">
			<h2>Explore your local intersection audit</h2>
			<p>
				Open the JSON from Gerardus <code>tools/route_coverage.py</code>. It joins the visit table
				to a local street map. The file stays in this tab.
			</p>
			<p>
				Inspect each pass, compare wall and kerb checks, and plan repeat passes on Broadway, Gough
				and Lombard.
			</p>
		</section>
	{:else if planning}
		{#key atlas}<PassPlanner {atlas} />{/key}
	{:else}
		<section class="panel">
			<div class="filters">
				<label>
					Source
					<select aria-label="Source" bind:value={source} onchange={resetSelection}>
						<option value="">All sources ({sources.length})</option>
						{#each sources as name (name)}
							<option value={name}>
								{sourceName(name)} ({atlas.visits.filter((v) => v.source === name).length})
							</option>
						{/each}
					</select>
				</label>
				<label>
					Show
					<select aria-label="Show" bind:value={scope} onchange={resetSelection}>
						<option value="all">All visits</option>
						<option value="kerb">Kerb leads</option>
						<option value="wall">Wall agreement including leads</option>
						<option value="weak">Unconfirmed visits</option>
						<option value="repeat">Revisited nodes</option>
					</select>
				</label>
				{#if provisional}
					<label>
						<input type="checkbox" bind:checked={conditional} onchange={resetSelection} /> Include
						conditional visits ({provisional})
					</label>
				{/if}
				<button onclick={resetFilters}>Reset</button>
			</div>
			<div class="counts" aria-live="polite">
				<div><strong>{visits.length}</strong>Visits</div>
				<div><strong>{stops.length}</strong>Distinct nodes</div>
				<div><strong>{visits.filter((v) => v.walls).length}</strong>Both wall grids</div>
				<div><strong>{visits.filter((v) => v.kerb).length}</strong>Also beat kerb shifts</div>
			</div>
		</section>
		<div class="layout">
			<section class="panel map">
				<div class="toggles">
					<label><input type="checkbox" bind:checked={links} /> Link visit order</label>
					<label>
						<input type="checkbox" bind:checked={gaps} onchange={resetSelection} /> No audit visit ({(
							Object.keys(atlas.nodes).length - known.size
						).toLocaleString('en')})
					</label>
				</div>
				{#key atlas}
					<CityCoverageMap
						{atlas}
						{visits}
						{stops}
						{selected}
						{links}
						{gaps}
						select={(id) => (chosen = id)}
					/>
				{/key}
				<div class="legend">
					{#each evidence as label, i (label)}
						<span><i class={'dot d' + i}></i>{label}</span>
					{/each}
					<span><i class="dot ring"></i>Conditional</span>
				</div>
				<p class="note">
					Each marker shows the strongest visible check at that node. Dashed lines show visit order
					only. Gaps use the entire file.
				</p>
			</section>
			<aside class="panel">
				<div class="search">
					<input
						type="search"
						placeholder="Find visited street or node"
						aria-label="Find visited street or node"
						bind:value={query}
						oninput={resetSelection}
					/>
				</div>
				{#if focus}
					<div class="detail">
						<span class="eyebrow">
							Node {selected} · {rows.length} visible {rows.length === 1 ? 'visit' : 'visits'}
						</span>
						<h2>{focus.name}</h2>
						<p>{focus.at[0].toFixed(6)}, {focus.at[1].toFixed(6)}</p>
						{#if !rows.length}<p>
								No visit in this audit. Consider this junction for a future pass.
							</p>{/if}
						{#each rows as row (row)}
							<article>
								<div class="status"><i class={'dot d' + level(row)}></i>{evidence[level(row)]}</div>
								<b>{sourceName(row.source)} · #{row.visit} · {row.t_s.toFixed(1)} s</b>
								<p>Closest approach {row.approach_m.toFixed(1)} m</p>
								{#if row.conditional}<p class="warn">
										Depends on the Union–Fillmore hypothesis.
									</p>{/if}
								<table>
									<thead>
										<tr><th>Grid</th><th>Held</th><th>East</th><th>North</th><th>Yaw</th></tr>
									</thead>
									<tbody>
										{#each row.grids as g, i (i)}
											<tr>
												<th>{i === 0 ? '50' : '25'} cm</th>
												{#if g}
													<td>{(100 * g.held).toFixed(1)}%</td>
													{#each g.pose as value, j (j)}<td>
															{value.toFixed(2)}{j === 2 ? '°' : ''}
														</td>{/each}
												{:else}
													<td colspan="4">No search</td>
												{/if}
											</tr>
										{/each}
									</tbody>
								</table>
							</article>
						{/each}
						{#if rows.length}<p>
								Held is the share of test points within 50 cm of a wall. East and north are proposed
								shifts in metres. Absolute accuracy is unknown.
							</p>{/if}
					</div>
				{:else}
					<p class="detail">No matching visits. Change the filters or clear the search.</p>
				{/if}
				<div class="list">
					{#each candidates.slice(page * pageSize, (page + 1) * pageSize) as stop (stop.id)}
						<button
							class="row"
							aria-pressed={selected === stop.id}
							onclick={() => (chosen = stop.id)}
						>
							<i class={'dot d' + stop.rank}></i>
							<span>{stop.name}<span class="sr-only"> · {evidence[stop.rank]}</span></span>
							<b>{stop.visits.length}</b>
						</button>
					{/each}
					{#if candidates.length > pageSize}
						<div class="pager">
							<button disabled={page === 0} onclick={() => page--}>Previous</button>
							<span>{page + 1} / {Math.ceil(candidates.length / pageSize)}</span>
							<button disabled={(page + 1) * pageSize >= candidates.length} onclick={() => page++}>
								Next
							</button>
						</div>
					{/if}
				</div>
			</aside>
		</div>
		<details class="panel">
			<summary>Evidence and limitations · {fileName}</summary>
			<p>
				{Object.keys(atlas.street_tiles).length} DataSF tiles · {Object.keys(
					atlas.nodes
				).length.toLocaleString('en')} named nodes at active endpoints, including paths and alleys. A
				repeated visit can come from one recording.
			</p>
			<p>
				Wall agreement requires both 50 cm and 25 cm searches to pass and agree on the correction. A
				kerb lead also beats all four shifted kerb controls at both scales. Conditional visits
				depend on a provisional start at Union and Fillmore.
			</p>
			<p>
				These checks identify places to revisit. They cannot establish a verified route, façade
				area, or a localisation success rate.
			</p>
			<p>Audit SHA-256 <code>{atlas.audit_sha256}</code></p>
		</details>
	{/if}
</main>

<style>
	main {
		height: calc(100dvh - var(--headerHeight));
		overflow: auto;
		align-content: start;
	}
	.shell {
		--edge: color-mix(in srgb, currentColor 17%, transparent);
		--soft: color-mix(in srgb, currentColor 5%, transparent);
		max-width: 105rem;
		margin-right: auto;
		padding: 1.4rem;
		display: grid;
		gap: 1rem;
		grid-template-columns: minmax(0, 1fr);
		grid-auto-rows: max-content;
		font-size: 0.875rem;
	}
	.actions,
	header,
	.filters,
	.legend,
	.toggles,
	.pager,
	.status,
	label {
		display: flex;
		align-items: center;
		gap: 0.65rem;
		flex-wrap: wrap;
	}
	header,
	.pager {
		justify-content: space-between;
	}
	a {
		font-weight: 600;
		font-size: 0.8rem;
		text-decoration: underline;
		text-underline-offset: 0.2em;
	}
	h1 {
		font-size: 1.8rem;
		letter-spacing: -0.04em;
		font-weight: 650;
		margin-top: 0.3rem;
	}
	h2 {
		font-size: 1rem;
		font-weight: 700;
		line-height: 1.35;
		margin: 0.25rem 0;
	}
	p {
		opacity: 0.78;
		line-height: 1.45;
		font-size: 0.82rem;
	}
	.panel,
	button,
	input[type='search'],
	select {
		border: 1px solid var(--edge);
		border-radius: 0.65rem;
		min-width: 0;
	}
	.panel {
		overflow: hidden;
	}
	button,
	input[type='search'],
	select {
		padding: 0.45rem 0.75rem;
		background: transparent;
		font-size: 0.84rem;
	}
	select {
		max-width: 100%;
	}
	option {
		background: Canvas;
		color: CanvasText;
	}
	button,
	select,
	summary,
	label {
		cursor: pointer;
	}
	button:hover,
	button[aria-pressed='true'] {
		background: var(--soft);
	}
	button:disabled {
		opacity: 0.5;
	}
	button.primary {
		background: #15665f;
		color: white;
		font-weight: 600;
		padding: 0.7rem 1rem;
	}
	.filters,
	.legend,
	.toggles,
	.note,
	.pager {
		padding: 0.85rem 1rem;
		gap: 1rem;
	}
	.filters {
		border-bottom: 1px solid var(--edge);
	}
	.filters button {
		margin-left: auto;
	}
	.counts {
		display: grid;
		grid-template-columns: repeat(4, 1fr);
		font-size: 0.82rem;
	}
	.counts div {
		padding: 0.8rem 1rem;
		border-right: 1px solid var(--edge);
	}
	.counts div:last-child {
		border: 0;
	}
	strong {
		display: block;
		font-size: 1.7rem;
		line-height: 1.25;
		font-variant-numeric: tabular-nums;
	}
	.layout {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(21rem, 27%);
		gap: 1rem;
		align-items: start;
	}
	.empty,
	details,
	.detail {
		padding: 1.1rem;
	}
	.empty {
		padding: 2.25rem;
	}
	.empty p,
	details p {
		max-width: 78ch;
		margin-top: 0.6rem;
	}
	.note {
		padding-top: 0;
	}
	.legend,
	.toggles,
	.pager {
		font-size: 0.8rem;
	}
	.dot {
		display: inline-block;
		width: 0.68rem;
		height: 0.68rem;
		border-radius: 50%;
		box-shadow: inset 0 0 0 1px #0002;
		flex-shrink: 0;
	}
	.legend .dot {
		margin-right: 0.35rem;
	}
	.d0 {
		background: #a1aec2;
	}
	.d1 {
		background: #4fd5d1;
	}
	.d2 {
		background: #ffbf55;
	}
	.ring {
		border: 2px dashed #b169e2;
	}
	article {
		margin: 0.75rem 0;
		padding-top: 0.75rem;
		border-top: 1px solid var(--edge);
		font-size: 0.8rem;
	}
	.eyebrow,
	.status {
		font-size: 0.72rem;
		letter-spacing: 0.055em;
		text-transform: uppercase;
		font-weight: 650;
	}
	.status {
		margin-bottom: 0.4rem;
	}
	.error,
	.warn {
		background: #ffbf5529;
		padding: 0.45rem;
		border-left: 3px solid #ffbf55;
		margin: 0.35rem 0;
	}
	table {
		width: 100%;
		font-size: 0.73rem;
		font-variant-numeric: tabular-nums;
		text-align: right;
		margin-top: 0.5rem;
	}
	th:first-child {
		text-align: left;
	}
	th,
	td {
		padding: 0.25rem 0.1rem;
	}
	thead {
		background: var(--soft);
	}
	.list {
		border-top: 1px solid var(--edge);
		padding: 0.75rem;
		max-height: 22rem;
		overflow: auto;
	}
	.search {
		padding: 0.8rem 1rem 0;
	}
	.search input {
		width: 100%;
	}
	.row {
		width: 100%;
		display: flex;
		gap: 0.5rem;
		align-items: center;
		border: 0;
		border-radius: 0.35rem;
		font-size: 0.74rem;
		text-align: left;
	}
	.row b {
		margin-left: auto;
	}
	.pager {
		padding: 0.5rem 0.15rem;
	}
	code {
		overflow-wrap: anywhere;
	}
	@media (max-width: 980px) {
		.layout {
			grid-template-columns: minmax(0, 1fr);
		}
		.shell {
			padding: 0.75rem;
		}
	}
	@media (max-width: 610px) {
		.counts {
			grid-template-columns: 1fr 1fr;
		}
		.filters button {
			margin-left: 0;
		}
		.detail {
			padding: 0.75rem;
		}
		.toggles,
		.legend {
			gap: 0.5rem;
		}
	}
</style>
