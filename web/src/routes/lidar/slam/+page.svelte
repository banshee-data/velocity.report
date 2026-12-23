<script lang="ts">
	import { resolve } from '$app/paths';
	import { mdiFolderOpenOutline, mdiMapMarkerPath } from '@mdi/js';
	import { Icon } from 'svelte-ux';
	import RouteMap from '#lib/slam/RouteMap.svelte';
	import ObjectReview from '#lib/slam/ObjectReview.svelte';
	import { readObjectReport, type ObjectReport } from '#lib/slam/object-review.js';
	import {
		PASSES,
		bandLabel,
		coverageKey,
		emptyRoute,
		faceArea,
		openRouteFiles,
		routeTracks,
		sampleAt,
		type Arm,
		type Pass,
		type Route
	} from '#lib/slam/route-debug.js';

	const arms: Arm[] = ['a_b', 'b_only', 'a_only'];
	const format = new Intl.NumberFormat('en', { maximumFractionDigits: 1 });
	const decimal = (value: number | null | undefined, digits = 2) =>
		value == null ? '—' : value.toFixed(digits);
	const percent = (value: number | null | undefined) =>
		value == null ? '—' : `${decimal(100 * value, 1)}%`;
	const squareMetres = (value: number | undefined) =>
		value == null ? '—' : `${format.format(value)} m²`;
	const datumNames = {
		'mapped-ground': 'Mapped ground',
		'nearest-sensor': 'Nearest viewing sensor'
	};

	let route = $state.raw<Route>(emptyRoute());
	let busy = $state(false);
	let error = $state('');
	let arm = $state<Arm | ''>('');
	let datum = $state<keyof typeof datumNames>('mapped-ground');
	let surveyKey = $state('');
	let band = $state(-1);
	let activePass = $state<Pass>('pass2');
	let hidden = $state<Pass[]>([]);
	let time = $state(0);
	let selectedBuilding = $state('');
	let selectedIndex = $state(0);
	let fitRequest = $state(0);
	let basemap = $state(false);
	let filesInput: HTMLInputElement;
	let folderInput: HTMLInputElement;
	let motionInput: HTMLInputElement;
	let reports = $state.raw<{ name: string; report: ObjectReport }[]>([]);

	async function loadMotion(event: Event & { currentTarget: HTMLInputElement }) {
		const files = Array.from(event.currentTarget.files ?? []);
		event.currentTarget.value = '';
		if (!files.length) return;
		busy = true;
		error = '';
		try {
			if (files.reduce((n, f) => n + f.size, 0) > 128 * 1024 * 1024)
				throw new Error('Choose up to 128 MiB of local object reviews.');
			const loaded = await Promise.all(
				files.map(async (file) => ({
					name: file.name,
					report: readObjectReport(JSON.parse(await file.text()))
				}))
			);
			reports = loaded;
		} catch (failure) {
			error = failure instanceof Error ? failure.message : 'Could not read motion reviews.';
		} finally {
			busy = false;
		}
	}

	const availableArms = $derived(
		arms.filter((a) => route.tracks[a] || route.coverage.some((c) => c.arm === a))
	);
	const surveys = $derived(route.coverage.filter((c) => c.arm === arm));
	const datums = $derived([...new Set(surveys.map((report) => report.height_datum))]);
	const datumSurveys = $derived(surveys.filter((report) => report.height_datum === datum));
	const coverage = $derived(
		datumSurveys.find((report) => coverageKey(report) === surveyKey) ?? datumSurveys.at(-1)
	);
	const geometry = $derived(routeTracks(route, arm));
	const hasMap = $derived(Boolean(coverage || geometry.tracks.length));
	const period = $derived(1 / (route.bridge?.rotation_hz ?? 10));
	const range = $derived.by(() => {
		if (route.bridge) return route.bridge.window_s;
		const windows = geometry.tracks.map((track) => [
			track.points[0].t_s,
			track.points[track.points.length - 1].t_s
		]);
		if (coverage) windows.push(coverage.motion_window_s);
		if (!windows.length) return [0, 0];
		return [Math.min(...windows.map(([a]) => a)), Math.max(...windows.map(([, b]) => b))];
	});
	const track = $derived(geometry.tracks.find((t) => t.id === activePass));
	const pose = $derived(track ? sampleAt(track.points, time, period / 2 + 1e-6) : undefined);
	const rotation = $derived(route.rotations.find((r) => Math.abs(r.t - time) <= period / 2 + 1e-6));
	const building = $derived(coverage?.buildings[selectedBuilding]);
	const face = $derived(building?.faces[selectedIndex]);
	const chosenArea = $derived(coverage && (band < 0 ? coverage.area : coverage.by_height[band]));
	const detail = $derived(face && faceArea(face, band));
	const coverageWindow = $derived(
		coverage && range[1] > range[0]
			? [
					Math.max(0, (100 * (coverage.motion_window_s[0] - range[0])) / (range[1] - range[0])),
					Math.min(100, (100 * (coverage.motion_window_s[1] - range[0])) / (range[1] - range[0]))
				]
			: undefined
	);
	const gapsOnTimeline = $derived(
		range[1] > range[0]
			? (coverage?.skipped_intervals ?? []).map(
					(gap) => (100 * (gap.from_s - range[0])) / (range[1] - range[0])
				)
			: []
	);

	function selectArm(value: Arm | '') {
		arm = value;
		surveyKey = '';
		const first = route.coverage.find((report) => report.arm === arm);
		if (
			!route.coverage.some((report) => report.arm === arm && report.height_datum === datum) &&
			first
		) {
			datum = first.height_datum;
		}
		band = -1;
		selectedBuilding = '';
		selectedIndex = 0;
		if (geometry.tracks.some((t) => t.id === 'pass2')) activePass = 'pass2';
		else if (arm && route.tracks[arm]) activePass = arm;
		else activePass = geometry.tracks[0]?.id ?? 'pass2';
	}

	async function load(event: Event & { currentTarget: HTMLInputElement }) {
		const files = Array.from(event.currentTarget.files ?? []);
		event.currentTarget.value = '';
		if (!files.length) return;
		busy = true;
		error = '';
		try {
			const firstLoad = !route.label;
			const previousCount = route.coverage.length;
			route = await openRouteFiles(files, route);
			reports = [];
			const available = arms.filter(
				(a) => route.tracks[a] || route.coverage.some((c) => c.arm === a)
			);
			const newSurvey =
				route.coverage.length > previousCount && !route.coverage.some((c) => c.arm === arm)
					? route.coverage.at(-1)
					: undefined;
			selectArm(newSurvey?.arm ?? (arm && available.includes(arm) ? arm : (available[0] ?? '')));
			if (firstLoad || time < range[0] || time > range[1]) time = range[0];
			fitRequest++;
		} catch (failure) {
			error = failure instanceof Error ? failure.message : 'Could not read the selected artifacts.';
		} finally {
			busy = false;
		}
	}

	function clear() {
		reports = [];
		route = emptyRoute();
		arm = '';
		error = '';
		basemap = false;
		time = 0;
		hidden = [];
	}

	function pickSample(pass: Pass, at: number) {
		activePass = pass;
		time = at;
	}

	function pickFace(id: string, index: number) {
		selectedBuilding = id;
		selectedIndex = index;
	}
</script>

<svelte:head><title>SLAM route debug · velocity.report</title></svelte:head>

<main id="main-content" class="mx-auto max-w-[104rem] space-y-4 px-4 py-6 sm:px-6">
	<header class="flex flex-wrap items-start justify-between gap-4">
		<div>
			<div class="flex items-center gap-2">
				<Icon data={mdiMapMarkerPath} size={24} class="text-primary" />
				<h1 class="text-2xl font-semibold tracking-tight">SLAM route debug</h1>
			</div>
			<p class="text-surface-content/65 mt-1 max-w-3xl truncate text-sm" title={route.label}>
				{reports.length
					? 'Inspect point clouds, vector alignment and roadside candidates.'
					: route.label ||
						'Inspect odometry, endpoint placement, and observed wall area from local Gerardus reports.'}
			</p>
		</div>
		<div class="flex flex-wrap gap-2">
			<a class="action" href={resolve('/lidar/slam/city-coverage')}>Citywide coverage</a>
			<input
				class="hidden"
				type="file"
				multiple
				accept=".json,application/json"
				aria-label="Select motion reviews"
				bind:this={motionInput}
				onchange={loadMotion}
			/>
			<button type="button" class="action" disabled={busy} onclick={() => motionInput.click()}>
				Review motion passes
			</button>
			<input
				type="file"
				multiple
				accept=".json,application/json"
				class="hidden"
				aria-label="Select route JSON files"
				bind:this={filesInput}
				onchange={load}
			/>
			<input
				type="file"
				webkitdirectory
				multiple
				class="hidden"
				aria-label="Select a run folder"
				bind:this={folderInput}
				onchange={load}
			/>
			<button
				type="button"
				class="action primary"
				disabled={busy}
				onclick={() => folderInput.click()}
			>
				<Icon data={mdiFolderOpenOutline} size={17} /> Open run folder
			</button>
			<button type="button" class="action" disabled={busy} onclick={() => filesInput.click()}>
				Add JSON files
			</button>
			{#if route.label || reports.length}<button
					type="button"
					class="action"
					disabled={busy}
					onclick={clear}
				>
					Clear
				</button>{/if}
		</div>
	</header>

	{#if busy}<p role="status" class="text-surface-content/75 text-sm">Reading local reports…</p>{/if}
	{#if error}<p role="alert" class="rounded-lg border border-red-400/40 bg-red-400/10 p-3 text-sm">
			{error}
		</p>{/if}

	{#if reports.length}
		{#key reports}<ObjectReview {reports} />{/key}
	{:else if !route.label}
		<section class="empty panel">
			<div class="max-w-md">
				<Icon data={mdiMapMarkerPath} size={40} class="text-primary" />
				<h2 class="mt-3 text-lg font-semibold">Open a Gerardus run</h2>
				<p class="text-surface-content/70 mt-2 text-sm">
					Open the folder from <code>slam run</code>, then add
					<code>coverage.json</code>
					from
					<code>slam coverage</code>. You can also open a coverage report on its own.
				</p>
				<p class="text-surface-content/60 mt-3 text-xs">
					Files stay in this browser. Street map tiles are optional.
				</p>
			</div>
		</section>
	{:else}
		<div class="workspace">
			<section class="panel map-panel" aria-label="Route map and time controls">
				<div class="toolbar">
					<label class="control">
						Placement
						<select value={arm} onchange={(e) => selectArm(e.currentTarget.value as Arm | '')}>
							<option value="">Local odometry</option>
							{#each availableArms as a (a)}
								<option value={a}>{PASSES[a].label}</option>
							{/each}
						</select>
					</label>
					{#if geometry.origin}
						<label
							class="flex items-center gap-2 text-xs"
							title="Loading street tiles shares the current map extent with OpenStreetMap"
						>
							<input type="checkbox" bind:checked={basemap} />
							Street tiles (OpenStreetMap)
						</label>
					{/if}
					<button
						type="button"
						class="action ml-auto"
						disabled={!hasMap}
						onclick={() => fitRequest++}
					>
						Fit map
					</button>
				</div>
				{#if hasMap}
					{#key Boolean(geometry.origin)}
						<RouteMap
							tracks={geometry.tracks}
							origin={geometry.origin}
							{coverage}
							{band}
							{time}
							{period}
							{activePass}
							{hidden}
							selectedFace={selectedBuilding ? `${selectedBuilding}/${selectedIndex}` : ''}
							{basemap}
							{fitRequest}
							onFace={pickFace}
							onSample={pickSample}
						/>
					{/key}
				{:else}
					<div class="empty text-surface-content/65 p-5 text-sm">
						Add an odometry trajectory, placed arm, or coverage report to draw the map.
					</div>
				{/if}
				<div class="map-controls">
					{#if geometry.tracks.length}
						<div class="flex flex-wrap gap-x-5 gap-y-2 text-xs" aria-label="Show passes">
							{#each geometry.tracks as t (t.id)}
								<label class="flex items-center gap-2">
									<input
										type="checkbox"
										checked={!hidden.includes(t.id)}
										onchange={(e) => {
											hidden = e.currentTarget.checked
												? hidden.filter((v) => v !== t.id)
												: [...hidden, t.id];
										}}
									/>
									<span class="dot" style:background={PASSES[t.id].colour}></span>{PASSES[t.id]
										.label}
								</label>
							{/each}
						</div>
					{/if}
					{#if range[1] > range[0]}
						<label class="block space-y-1 text-xs font-medium">
							<span class="flex items-center justify-between">
								<span>Session time</span>
								<span class="tabular-nums">{decimal(time)} s</span>
							</span>
							<div class="relative">
								{#if coverageWindow}
									<span
										class="coverage-window"
										style:left={`${coverageWindow[0]}%`}
										style:width={`${coverageWindow[1] - coverageWindow[0]}%`}
										aria-hidden="true"
									></span>
								{/if}
								{#each gapsOnTimeline as left, i (i)}
									<span class="coverage-gap" style:left={`${left}%`} aria-hidden="true"></span>
								{/each}
								<input type="range" min={range[0]} max={range[1]} step="any" bind:value={time} />
							</div>
						</label>
						{#if coverage}<p class="text-surface-content/60 text-xs">
								Survey window {decimal(coverage.motion_window_s[0], 1)}–{decimal(
									coverage.motion_window_s[1],
									1
								)} s
							</p>{/if}
					{/if}
					{#if arm && geometry.tracks.some((t) => t.id === arm) && geometry.tracks.length > 1}
						<p class="text-surface-content/60 text-xs">
							Odometry passes are aligned at the first shared pose for comparison.
						</p>
					{/if}
				</div>
			</section>

			<aside class="panel inspector" aria-label="Coverage and wall inspector">
				<div class="section">
					<h2 class="font-semibold">Wall coverage</h2>
					{#if coverage}
						<label class="control mt-3">
							Height reference
							<select
								bind:value={datum}
								onchange={() => {
									band = -1;
									selectedBuilding = '';
								}}
							>
								{#each datums as reference (reference)}
									<option value={reference}>{datumNames[reference]}</option>
								{/each}
							</select>
						</label>
						{#if datumSurveys.length > 1}
							<label class="control mt-3">
								Coverage report
								<select
									value={coverageKey(coverage)}
									onchange={(event) => {
										surveyKey = event.currentTarget.value;
										band = -1;
										selectedBuilding = '';
										selectedIndex = 0;
									}}
								>
									{#each datumSurveys as report (coverageKey(report))}
										<option value={coverageKey(report)}>
											{decimal(report.motion_window_s[0], 1)}–{decimal(
												report.motion_window_s[1],
												1
											)} s · {report.cell_m} m cells
											{report.replay
												? `· stride ${report.replay.azimuth_stride}`
												: '· original points'}
										</option>
									{/each}
								</select>
							</label>
						{/if}
						<div class="mt-4 flex items-baseline gap-2">
							<strong class="text-3xl font-semibold tabular-nums">
								{percent(chosenArea?.supported_share)}
							</strong>
							<span class="text-surface-content/65 text-sm">
								{band < 0 ? 'All heights' : bandLabel(coverage.edges, band)}
							</span>
						</div>
						<p class="text-surface-content/75 mt-1 text-sm">
							{squareMetres(chosenArea?.supported_m2)} of {squareMetres(chosenArea?.eligible_m2)} eligible
						</p>
						<p class="text-surface-content/60 mt-1 text-xs">
							{percent(coverage.evaluated_elapsed_share)} of driving time evaluated
						</p>
						{#if chosenArea?.three_view_m2 !== undefined}
							<p class="text-surface-content/60 mt-1 text-xs">
								{squareMetres(chosenArea.three_view_m2)} in view for at least three rotations
							</p>
						{/if}

						<table class="mt-4 w-full text-sm tabular-nums">
							<thead>
								<tr class="text-surface-content/65 text-xs">
									<th scope="col" class="text-left font-medium">Height band</th>
									<th scope="col" class="text-right font-medium">Supported / eligible</th>
									<th scope="col" class="text-right font-medium">Share</th>
								</tr>
							</thead>
							<tbody>
								{#each [coverage.area, ...coverage.by_height] as a, i (i)}
									<tr class:band-selected={band === i - 1}>
										<th scope="row" class="font-normal">
											<button
												type="button"
												class="band-button"
												aria-pressed={band === i - 1}
												onclick={() => {
													band = i - 1;
												}}
											>
												{i === 0 ? 'All heights' : bandLabel(coverage.edges, i - 1)}
											</button>
										</th>
										<td class="text-right text-xs">
											{format.format(a.supported_m2)} / {format.format(a.eligible_m2)} m²
										</td>
										<td class="pl-2 text-right">{percent(a.supported_share)}</td>
									</tr>
								{/each}
							</tbody>
						</table>
						{#if band >= 0 && !Object.values(coverage.buildings).some((b) => b.faces[0]?.by_height)}
							<p class="text-surface-content/65 mt-2 text-xs">
								This report has route-wide bands. Generate a new coverage report for per-face bands.
							</p>
						{/if}
						<div class="text-surface-content/65 mt-3 flex flex-wrap gap-x-3 gap-y-1 text-xs">
							{#each [['#6b7280', 'Unavailable'], ['#e55a65', '0%'], ['#f59e0b', 'Below 10%'], ['#f4d35e', '10–30%'], ['#4ade80', '30%+']] as [colour, label] (label)}
								<span class="flex items-center gap-1">
									<span class="dot" style:background={colour}></span>{label}
								</span>
							{/each}
						</div>
					{:else}
						<p class="text-surface-content/65 mt-2 text-sm">
							Add the coverage JSON for this placement to colour the mapped walls.
						</p>
					{/if}
				</div>

				{#if coverage && Object.keys(coverage.buildings).length > 0}
					<div class="section border-surface-300/65 border-t">
						<h2 class="font-semibold">Wall inspector</h2>
						<div class="mt-3 grid grid-cols-2 gap-2">
							<label class="control">
								Building
								<select
									value={selectedBuilding}
									onchange={(e) => pickFace(e.currentTarget.value, 0)}
								>
									<option value="">Select a building</option>
									{#each Object.keys(coverage.buildings).sort() as id (id)}<option value={id}>
											{id}
										</option>{/each}
								</select>
							</label>
							<label class="control">
								Face
								<select bind:value={selectedIndex} disabled={!building}>
									{#each (building?.faces ?? []).keys() as i (i)}<option value={i}>
											Face {i + 1}
										</option>{/each}
								</select>
							</label>
						</div>
						{#if detail}
							<p class="mt-3 text-sm tabular-nums">
								<strong>{percent(detail.supported_share)}</strong> · {squareMetres(
									detail.supported_m2
								)} of {squareMetres(detail.eligible_m2)}
							</p>
						{:else}
							<p class="text-surface-content/65 mt-3 text-xs">
								{building
									? 'Area is unavailable in this band.'
									: 'Select a wall on the map or choose a building.'}
							</p>
						{/if}
					</div>
				{/if}
			</aside>
		</div>

		<div class="workspace">
			<section class="panel section" aria-label="Pass diagnostics">
				<div class="flex flex-wrap items-center justify-between gap-3">
					<h2 class="font-semibold">Pass diagnostics</h2>
					{#if geometry.tracks.length}
						<label class="control">
							Inspect pass
							<select bind:value={activePass}>
								{#each geometry.tracks as t (t.id)}<option value={t.id}>
										{PASSES[t.id].label}
									</option>{/each}
							</select>
						</label>
					{/if}
				</div>
				{#if route.bridge}
					<div class="overflow-x-auto">
						<table class="diagnostics mt-3 w-full text-sm tabular-nums">
							<thead>
								<tr>
									<th scope="col">Pass</th><th scope="col">Registered</th><th scope="col">
										Turning RMS
									</th><th scope="col">Straight RMS</th><th scope="col">Travel</th>
								</tr>
							</thead>
							<tbody>
								{#each ['pass1', 'pass2'] as id (id)}
									{@const key = id as 'pass1' | 'pass2'}
									{@const stats = route.bridge[key]}
									<tr>
										<th scope="row">{PASSES[key].label}</th><td>
											{percent(stats.registered_share)}
										</td><td>{decimal(stats.rms_turning_m, 3)} m</td><td>
											{decimal(stats.rms_straight_m, 3)} m
										</td><td>{decimal(stats.path_length_m, 0)} m</td>
									</tr>
								{/each}
							</tbody>
						</table>
					</div>
					<p class="text-surface-content/65 mt-2 text-xs">
						Reverse disagreement {decimal(route.bridge.reverse.end_disagreement_m)} m at the end · {decimal(
							route.bridge.reverse.max_disagreement_m
						)} m maximum
						{#if !route.tracks.reverse}
							· Reverse trajectory unavailable in these files{/if}
					</p>
				{/if}
				{#if pose}
					<dl
						class="border-surface-300/65 mt-4 grid grid-cols-2 gap-3 border-t pt-3 text-sm tabular-nums sm:grid-cols-4"
					>
						<div>
							<dt>Frame</dt>
							<dd>{pose.frame}</dd>
						</div>
						<div>
							<dt>Residual</dt>
							<dd>{decimal(pose.quality?.residual_m, 3)} m</dd>
						</div>
						<div>
							<dt>Inliers</dt>
							<dd>{percent(pose.quality?.inlier_fraction)}</dd>
						</div>
						<div>
							<dt>Pass 2 rank</dt>
							<dd>
								{rotation?.rank ?? '—'}{rotation?.keyframe ? ' · keyframe' : ''}
							</dd>
						</div>
					</dl>
				{:else if track}
					<p class="text-surface-content/65 mt-3 text-sm">
						No pose for this pass at {decimal(time)} s.
					</p>
				{/if}
				{#if route.bridge?.notes.length}
					<details class="mt-4 text-sm">
						<summary>Run notes</summary>
						<ul class="mt-2 list-disc pl-5">
							{#each route.bridge.notes as note, i (i)}<li>{note}</li>{/each}
						</ul>
					</details>
				{/if}
			</section>
			<section class="panel section" aria-label="Endpoint and gap diagnostics">
				<h2 class="font-semibold">Handovers and gaps</h2>
				{#if route.bridge}
					<dl class="mt-2 grid grid-cols-2 gap-2 text-sm">
						{#each ['start', 'end'] as end (end)}
							{@const handover = route.bridge.handovers[end]}
							<div>
								<dt class="capitalize">{end}</dt>
								<dd>
									{handover ? (handover.passed ? 'Passed' : 'Failed') : 'Unavailable'}
								</dd>
								{#if handover}
									<dd class="text-surface-content/65 text-xs">
										Separation {decimal(handover.separation)} · p75 {decimal(handover.p75_m, 3)} m · Closure
										{decimal(handover.closure_m, 3)} m
									</dd>
									{#if handover.reason && !handover.passed}<dd
											class="text-surface-content/65 text-xs"
										>
											{handover.reason}
										</dd>{/if}
								{/if}
							</div>
						{/each}
					</dl>
				{/if}
				{#if coverage?.missing_footprint_cells.length}
					<p class="text-surface-content/65 mt-3 text-xs">
						Missing footprint cells {coverage.missing_footprint_cells.join(', ')}
					</p>
				{/if}
				{#if coverage?.skipped_intervals.length}
					<ul class="mt-3 max-h-48 space-y-1 overflow-auto text-sm tabular-nums">
						{#each coverage.skipped_intervals as gap, i (i)}
							<li>
								<button
									class="action gap-button"
									type="button"
									onclick={() => {
										time = gap.from_s;
									}}
								>
									<span>{decimal(gap.from_s)}–{decimal(gap.to_s)} s</span>
									<span>{gap.reason.replaceAll('_', ' ')}</span>
								</button>
							</li>
						{/each}
					</ul>
				{:else if coverage}
					<p class="text-surface-content/65 mt-3 text-sm">
						No rotations were skipped in the survey.
					</p>
				{/if}
			</section>
		</div>
	{/if}
</main>

<style>
	main {
		height: calc(100dvh - var(--headerHeight));
		overflow: auto;
		align-content: start;
	}
	.workspace {
		display: grid;
		gap: 1rem;
		grid-template-columns: minmax(0, 2fr) minmax(20rem, 1fr);
		align-items: start;
	}
	.panel {
		border: 1px solid color-mix(in srgb, var(--color-surface-300) 70%, transparent);
		border-radius: 0.8rem;
		overflow: hidden;
	}
	.empty {
		display: grid;
		min-height: 18rem;
		place-items: center;
		padding: 2rem;
	}
	.toolbar,
	.map-controls,
	.section {
		padding: 0.85rem 1rem;
	}
	.toolbar {
		display: flex;
		flex-wrap: wrap;
		align-items: end;
		gap: 0.8rem;
	}
	.map-controls {
		display: grid;
		gap: 0.65rem;
	}
	.action,
	select {
		border: 1px solid var(--color-surface-300);
		border-radius: 0.45rem;
		background: var(--color-surface-100);
	}
	.action {
		display: inline-flex;
		align-items: center;
		gap: 0.35rem;
		padding: 0.45rem 0.65rem;
		font-size: 0.8rem;
	}
	.action:disabled {
		opacity: 0.5;
	}
	.action:hover:not(:disabled),
	.band-button:hover {
		background: var(--color-surface-200);
	}
	.action.primary {
		background: var(--color-primary);
		color: var(--color-primary-content);
		border-color: var(--color-primary);
	}
	.action.primary:hover:not(:disabled) {
		filter: brightness(1.12);
	}
	.control {
		display: grid;
		gap: 0.2rem;
		min-width: 0;
		font-size: 0.75rem;
		font-weight: 500;
		color: color-mix(in srgb, currentColor 75%, transparent);
	}
	select {
		padding: 0.3rem 0.45rem;
		max-width: 100%;
		color: var(--color-surface-content);
	}
	.dot {
		width: 0.55rem;
		height: 0.55rem;
		border-radius: 50%;
		display: inline-block;
	}
	input[type='range'] {
		width: 100%;
		display: block;
		position: relative;
		accent-color: var(--color-primary);
	}
	.coverage-window {
		display: block;
		height: 0.22rem;
		border-radius: 0.15rem;
		background: #4ade80;
		position: absolute;
		top: 0;
	}
	.coverage-gap {
		position: absolute;
		top: 0;
		width: 2px;
		height: 0.22rem;
		background: #ef6874;
	}
	td,
	th {
		padding-block: 0.28rem;
	}
	.band-selected {
		background: color-mix(in srgb, var(--color-primary) 15%, transparent);
	}
	.band-button {
		display: block;
		width: 100%;
		text-align: left;
		padding: 0.15rem 0.35rem;
		white-space: nowrap;
	}
	.diagnostics tr {
		border-bottom: 1px solid color-mix(in srgb, var(--color-surface-300) 65%, transparent);
	}
	.diagnostics th,
	.diagnostics td {
		padding-right: 0.75rem;
		text-align: left;
		white-space: nowrap;
	}
	dt {
		color: color-mix(in srgb, currentColor 65%, transparent);
		font-size: 0.75rem;
	}
	.gap-button {
		width: 100%;
		justify-content: space-between;
	}
	@media (max-width: 1000px) {
		.workspace {
			grid-template-columns: minmax(0, 1fr);
		}
	}
</style>
