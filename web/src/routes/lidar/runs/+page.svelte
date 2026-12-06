<script lang="ts">
	/**
	 * LiDAR Runs Page
	 *
	 * Table layout with a detail panel that slides out to the right,
	 * matching the Clips page layout pattern.
	 */
	import {
		deleteRun,
		deleteRunTrack,
		getLabellingProgress,
		getLidarClips,
		getLidarRun,
		getLidarRuns,
		getRunTracks
	} from '#lib/api.js';
	import type { Run, LabellingProgress, LidarClip, RunTrack } from '#lib/types/lidar.js';
	import { clipQuery, linkedId, sweepQuery, tracksQuery } from '#lib/lidarLinks.js';
	import { clipForRun, frameModeLabel, labelShare, shortDigest } from '#lib/lidarRecords.js';
	import {
		clipSiteName,
		compareWithRecommended,
		differenceDetail,
		differenceSummary,
		groupRunsByClip,
		insertRunByCreated,
		type RunRow
	} from '#lib/runGroups.js';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { onMount } from 'svelte';
	import FollowingAnalysis from '#lib/components/FollowingAnalysis.svelte';
	import { Button } from 'svelte-ux';

	let runs: Run[] = [];
	let scenes: LidarClip[] = [];
	let loading = true;
	let error: string | null = null;

	// Selected run for detail panel
	let selectedRun: Run | null = null;
	let runTracks: RunTrack[] = [];
	let labellingProgress: LabellingProgress | null = null;
	let tracksLoading = false;

	/** The table's column count, for the rows that span it. */
	const COLUMNS = 8;

	/** Which folded rows and sweeps are open, by row key. */
	let expanded: Record<string, boolean> = {};

	$: groups = groupRunsByClip(runs, scenes);
	$: selectedComparison = selectedRun
		? compareWithRecommended(selectedRun, clipForRun(selectedRun, scenes))
		: null;

	function toggle(key: string) {
		expanded = { ...expanded, [key]: !expanded[key] };
	}

	/** Open the folds that hide a run, so a linked run shows in its group. */
	function revealRun(runId: string) {
		const open: Record<string, boolean> = {};
		for (const group of groupRunsByClip(runs, scenes)) {
			for (const row of group.rows) {
				const inner = row.kind === 'sweep' ? row.rows : [row];
				for (const r of inner) {
					const hidden = r.repeats.some((x) => x.run_id === runId);
					if (row.kind === 'sweep' && (hidden || r.run.run_id === runId)) {
						open[`sweep:${row.sweepId}`] = true;
					}
					if (hidden) open[`fold:${r.run.run_id}`] = true;
				}
			}
		}
		expanded = { ...expanded, ...open };
	}

	function clipName(clip: LidarClip): string {
		return clip.description || clip.clip_id.substring(0, 8);
	}

	function sweepModeName(mode: string): string {
		switch (mode) {
			case 'auto':
				return 'Auto-tune';
			case 'hint':
				return 'HINT tune';
			default:
				return 'Sweep';
		}
	}

	/** Build href for one sweep on the Sweeps page. */
	function sweepHref(sweepId: string): string {
		return `${resolve('/lidar/sweeps')}?${sweepQuery(sweepId)}`;
	}

	async function loadData() {
		loading = true;
		error = null;
		try {
			const [runsResult, scenesResult] = await Promise.all([
				getLidarRuns({ sweeps: true }),
				getLidarClips()
			]);
			runs = runsResult;
			scenes = scenesResult;
		} catch (e) {
			error = e instanceof Error ? e.message : 'Could not load run data.';
		} finally {
			loading = false;
		}
	}

	async function handleDeleteRun(run: Run) {
		if (
			!confirm(
				`Delete run ${run.run_id.substring(0, 8)}? This removes the run and all its tracks. Cannot be undone.`
			)
		) {
			return;
		}

		try {
			await deleteRun(run.run_id);
			await loadData();
			// If the selected run was deleted, clear the selection
			if (selectedRun && selectedRun.run_id === run.run_id) {
				deselectRun();
			}
		} catch (e) {
			error = e instanceof Error ? e.message : 'Could not delete run.';
		}
	}

	async function handleDeleteTrack(runId: string, trackId: string) {
		if (!confirm(`Delete track ${trackId}? Cannot be undone.`)) {
			return;
		}

		try {
			await deleteRunTrack(runId, trackId);
			// Reload tracks for the current run
			if (selectedRun && selectedRun.run_id === runId) {
				runTracks = runTracks.filter((t) => t.track_id !== trackId);
				// Reload labelling progress
				try {
					labellingProgress = await getLabellingProgress(runId);
				} catch {
					labellingProgress = null;
				}
			}
		} catch (e) {
			alert(e instanceof Error ? e.message : 'Could not delete track.');
		}
	}

	function handleKeyboardActivation(e: KeyboardEvent, action: () => void) {
		if (e.key === 'Enter' || e.key === ' ') {
			e.preventDefault();
			action();
		}
	}

	async function selectRun(run: Run) {
		selectedRun = run;
		tracksLoading = true;
		runTracks = [];
		labellingProgress = null;
		try {
			runTracks = await getRunTracks(run.run_id);
			try {
				labellingProgress = await getLabellingProgress(run.run_id);
			} catch {
				labellingProgress = null;
			}
		} catch {
			runTracks = [];
			labellingProgress = null;
		} finally {
			tracksLoading = false;
		}
	}

	function deselectRun() {
		selectedRun = null;
		runTracks = [];
		labellingProgress = null;
	}

	/** Extract filename from path (strip directory prefix). */
	function basename(path: string): string {
		const i = path.lastIndexOf('/');
		return i >= 0 ? path.substring(i + 1) : path;
	}

	function formatDate(iso: string): string {
		if (!iso) return '-';
		return new Date(iso).toLocaleString();
	}

	function formatNsDate(ns?: number): string {
		if (!ns) return '-';
		return new Date(ns / 1e6).toLocaleString();
	}

	function formatDuration(secs: number | undefined): string {
		if (secs == null || secs === 0) return '-';
		if (secs < 60) return `${secs.toFixed(1)}s`;
		if (secs < 3600) return `${Math.floor(secs / 60)}m ${Math.round(secs % 60)}s`;
		return `${Math.floor(secs / 3600)}h ${Math.round((secs % 3600) / 60)}m`;
	}

	function shortID(value?: string): string {
		if (!value) return '-';
		return value.length > 16 ? value.substring(0, 16) : value;
	}

	function statusColour(status: string): string {
		switch (status) {
			case 'completed':
				return 'bg-green-100 text-green-700';
			case 'running':
				return 'bg-blue-100 text-blue-700';
			case 'failed':
				return 'bg-red-100 text-red-700';
			default:
				return 'bg-gray-100 text-gray-700';
		}
	}

	/** Build href for the tracks page, passing the clip and run as query params. */
	function tracksHref(run: Run, scene: LidarClip | null): string {
		return `${resolve('/lidar/tracks')}?${tracksQuery({
			sensorId: run.sensor_id,
			clipId: scene?.clip_id,
			runId: run.run_id
		})}`;
	}

	/** Build href for one clip on the Clips page. */
	function clipHref(scene: LidarClip): string {
		return `${resolve('/lidar/clips')}?${clipQuery(scene.clip_id)}`;
	}

	/** Open a linked run, fetching it when it is older than the listed page. */
	async function openLinkedRun(runId: string) {
		let run = runs.find((r) => r.run_id === runId);
		if (!run) {
			try {
				run = await getLidarRun(runId, { sweeps: true });
				runs = insertRunByCreated(runs, run);
			} catch (e) {
				error = e instanceof Error ? e.message : 'Could not load the run.';
				return;
			}
		}
		revealRun(run.run_id);
		selectRun(run);
	}

	onMount(async () => {
		await loadData();
		// Other pages link to one run with ?id=; open it once the list is in.
		const linked = linkedId(page.url);
		if (linked) await openLinkedRun(linked);
	});
</script>

<svelte:head>
	<title>Runs — velocity.report</title>
</svelte:head>

{#snippet runRows(row: RunRow, clip: LidarClip | null, nested: boolean)}
	{@render runRow(row.run, clip, nested)}
	{#if row.repeats.length > 0}
		{@const key = `fold:${row.run.run_id}`}
		<tr class="border-surface-content/10 border-b">
			<td colspan={COLUMNS} class="px-4 py-1 text-xs {nested ? 'pl-10' : ''}">
				<button
					type="button"
					class="text-surface-content/60 hover:text-primary"
					aria-expanded={!!expanded[key]}
					on:click={() => toggle(key)}
				>
					{expanded[key]
						? `Hide ${row.repeats.length} identical`
						: `+ ${row.repeats.length} more, identical`}
				</button>
			</td>
		</tr>
		{#if expanded[key]}
			{#each row.repeats as repeat (repeat.run_id)}
				{@render runRow(repeat, clip, true)}
			{/each}
		{/if}
	{/if}
{/snippet}

{#snippet runRow(run: Run, clip: LidarClip | null, nested: boolean)}
	{@const share = labelShare(run.label_rollup)}
	{@const comparison = compareWithRecommended(run, clip)}
	{@const isSelected = selectedRun?.run_id === run.run_id}
	<tr
		class="border-surface-content/10 hover:bg-surface-200/50 border-b transition-colors {isSelected
			? 'bg-primary/5'
			: ''}"
	>
		<td
			class="cursor-pointer px-4 py-3 {nested ? 'pl-10' : ''}"
			on:click={() => selectRun(run)}
			on:keydown={(e) => handleKeyboardActivation(e, () => selectRun(run))}
			role="button"
			tabindex="0"
		>
			<span class="rounded px-2 py-0.5 text-xs font-medium {statusColour(run.status)}">
				{run.status}
			</span>
		</td>
		<td
			class="text-surface-content cursor-pointer px-4 py-3 text-sm"
			on:click={() => selectRun(run)}
			on:keydown={(e) => handleKeyboardActivation(e, () => selectRun(run))}
			role="button"
			tabindex="0"
		>
			{run.source_path ? basename(run.source_path) : run.source_type}
		</td>
		<td class="px-4 py-3 text-sm">
			<span
				class="rounded px-2 py-0.5 text-xs font-medium {run.frame_mode === 'full'
					? 'bg-primary/15 text-primary'
					: 'bg-surface-content/10 text-surface-content/70'}"
				title={run.frame_mode === 'full'
					? 'Full frames: background and foreground in every frame'
					: 'Foreground points only'}
			>
				{frameModeLabel(run.frame_mode)}
			</span>
		</td>
		<td
			class="text-surface-content/70 cursor-pointer px-4 py-3 text-sm whitespace-nowrap"
			on:click={() => selectRun(run)}
			on:keydown={(e) => handleKeyboardActivation(e, () => selectRun(run))}
			role="button"
			tabindex="0"
		>
			{#if run.params_hash}
				<code class="text-xs" title={run.params_hash}>{shortDigest(run.params_hash)}</code>
				{#if comparison.kind === 'recommended'}
					<span
						class="ml-1 rounded bg-green-100 px-1.5 py-0.5 text-xs text-green-700"
						title="The clip's recommended parameters"
					>
						= recommended
					</span>
				{:else if comparison.kind === 'differs'}
					<span
						class="ml-1 rounded bg-amber-100 px-1.5 py-0.5 text-xs text-amber-800"
						title={differenceDetail(comparison.differences)}
					>
						≠ {differenceSummary(comparison.differences)}
					</span>
				{/if}
			{:else}
				-
			{/if}
		</td>
		<td
			class="text-surface-content/70 cursor-pointer px-4 py-3 text-sm"
			on:click={() => selectRun(run)}
			on:keydown={(e) => handleKeyboardActivation(e, () => selectRun(run))}
			role="button"
			tabindex="0"
		>
			{run.total_tracks} / {run.confirmed_tracks}
		</td>
		<td
			class="text-surface-content/70 cursor-pointer px-4 py-3 text-sm"
			on:click={() => selectRun(run)}
			on:keydown={(e) => handleKeyboardActivation(e, () => selectRun(run))}
			role="button"
			tabindex="0"
		>
			{#if share}
				<div
					class="flex items-center gap-2 whitespace-nowrap"
					title="{share.labelled} of {share.total} tracks labelled in the macOS visualiser"
				>
					<div class="bg-surface-200 h-1.5 w-12 overflow-hidden rounded">
						<div class="h-full bg-green-500" style="width: {share.fraction * 100}%"></div>
					</div>
					<span class="text-xs">{share.labelled}/{share.total}</span>
				</div>
			{:else}
				-
			{/if}
		</td>
		<td
			class="text-surface-content/70 cursor-pointer px-4 py-3 text-sm"
			on:click={() => selectRun(run)}
			on:keydown={(e) => handleKeyboardActivation(e, () => selectRun(run))}
			role="button"
			tabindex="0"
		>
			{formatDate(run.created_at)}
		</td>
		<td class="px-4 py-3 text-center">
			<button
				type="button"
				class="text-surface-content/40 rounded px-2 py-1 text-xs transition-colors hover:bg-red-50 hover:text-red-600"
				on:click|stopPropagation={() => handleDeleteRun(run)}
				title="Delete run"
			>
				Delete
			</button>
		</td>
	</tr>
{/snippet}

<main id="main-content" class="vr-page">
	<!-- Header -->
	<div class="vr-toolbar">
		<div class="flex items-center justify-between">
			<div>
				<h1 class="text-surface-content text-2xl font-semibold">LiDAR Runs</h1>
				<p class="text-surface-content/60 mt-1 text-sm">
					Each run is one pass of the pipeline over a clip, a capture or live data, with its
					parameters and tracks
				</p>
			</div>
			<div class="flex gap-2">
				<Button variant="outline" on:click={loadData} disabled={loading}>
					{loading ? 'Loading...' : 'Refresh'}
				</Button>
			</div>
		</div>
	</div>

	<div class="flex flex-1 overflow-hidden">
		<!-- Left: Run List -->
		<div class="flex-1 overflow-y-auto p-6">
			{#if error}
				<div class="mb-4 rounded bg-red-50 px-4 py-3 text-sm text-red-600">
					{error}
					<button class="ml-2 underline" on:click={loadData}>Retry</button>
				</div>
			{/if}

			{#if loading}
				<div class="text-surface-content/50 py-12 text-center">Loading runs...</div>
			{:else if runs.length === 0}
				<div class="text-surface-content/50 py-12 text-center">
					<p>No runs yet.</p>
					<p class="mt-1 text-sm">Runs appear when a clip is replayed or live analysis starts.</p>
				</div>
			{:else}
				<div class="space-y-6">
					{#each groups as group (group.key)}
						<section
							class="bg-surface-100 border-surface-content/10 overflow-hidden rounded-lg border"
							aria-label={group.clip ? clipName(group.clip) : 'Runs with no clip'}
						>
							<header
								class="border-surface-content/10 bg-surface-200/60 flex flex-wrap items-baseline gap-x-4 gap-y-1 border-b px-4 py-3"
							>
								{#if group.clip}
									<h2 class="text-surface-content text-base font-semibold">
										{clipName(group.clip)}
									</h2>
									{#if clipSiteName(group.clip)}
										<span class="text-surface-content/60 text-sm">{clipSiteName(group.clip)}</span>
									{/if}
									<span class="text-surface-content/60 text-sm">
										{#if group.clip.recommended_params_hash}
											recommended
											<code class="text-xs" title={group.clip.recommended_params_hash}>
												{shortDigest(group.clip.recommended_params_hash)}
											</code>
										{:else}
											no recommended parameters
										{/if}
									</span>
									<span class="text-surface-content/60 text-sm">
										{group.runCount}
										{group.runCount === 1 ? 'run' : 'runs'}
									</span>
									<!-- eslint-disable svelte/no-navigation-without-resolve -->
									<a
										href={clipHref(group.clip)}
										class="text-primary ml-auto text-sm hover:underline"
									>
										Open clip →
									</a>
									<!-- eslint-enable svelte/no-navigation-without-resolve -->
								{:else}
									<h2 class="text-surface-content text-base font-semibold">No clip</h2>
									<span class="text-surface-content/60 text-sm">
										{group.runCount}
										{group.runCount === 1 ? 'run' : 'runs'} from a capture or live data no clip covers
									</span>
								{/if}
							</header>
							<table class="w-full">
								<thead>
									<tr class="border-surface-content/10 border-b">
										<th class="text-surface-content/70 px-4 py-2 text-left text-sm font-medium">
											Status
										</th>
										<th class="text-surface-content/70 px-4 py-2 text-left text-sm font-medium">
											Source
										</th>
										<th
											class="text-surface-content/70 px-4 py-2 text-left text-sm font-medium"
											title="What the run's VRLOG frames hold: foreground points only (FG), or background and foreground (Full)"
										>
											Frames
										</th>
										<th
											class="text-surface-content/70 px-4 py-2 text-left text-sm font-medium"
											title="The parameter set's digest, and how it differs from the clip's recommended set"
										>
											Parameters
										</th>
										<th class="text-surface-content/70 px-4 py-2 text-left text-sm font-medium">
											Tracks
										</th>
										<th class="text-surface-content/70 px-4 py-2 text-left text-sm font-medium">
											Labels
										</th>
										<th class="text-surface-content/70 px-4 py-2 text-left text-sm font-medium">
											Created
										</th>
										<th class="text-surface-content/70 px-4 py-2 text-center text-sm font-medium">
											Actions
										</th>
									</tr>
								</thead>
								<tbody>
									{#each group.rows as row (row.kind === 'sweep' ? `sweep:${row.sweepId}` : row.run.run_id)}
										{#if row.kind === 'sweep'}
											{@const key = `sweep:${row.sweepId}`}
											<tr class="border-surface-content/10 bg-surface-200/30 border-b">
												<td colspan={COLUMNS} class="px-4 py-2 text-sm">
													<button
														type="button"
														class="text-surface-content hover:text-primary mr-3 font-medium"
														aria-expanded={!!expanded[key]}
														on:click={() => toggle(key)}
													>
														{expanded[key] ? '▾' : '▸'}
														{sweepModeName(row.mode)}
														<code class="text-xs">{row.sweepId.substring(0, 8)}</code>
													</button>
													<span class="text-surface-content/60">
														{row.runs.length}
														{row.runs.length === 1 ? 'run' : 'runs'}
													</span>
													<!-- eslint-disable svelte/no-navigation-without-resolve -->
													<a
														href={sweepHref(row.sweepId)}
														class="text-primary ml-3 text-xs hover:underline"
													>
														Open sweep →
													</a>
													<!-- eslint-enable svelte/no-navigation-without-resolve -->
												</td>
											</tr>
											{#if expanded[key]}
												{#each row.rows as inner (inner.run.run_id)}
													{@render runRows(inner, group.clip, true)}
												{/each}
											{/if}
										{:else}
											{@render runRows(row, group.clip, false)}
										{/if}
									{/each}
								</tbody>
							</table>
						</section>
					{/each}
				</div>
			{/if}
		</div>

		<!-- Right: Detail Panel -->
		{#if selectedRun}
			{@const scene = clipForRun(selectedRun, scenes)}
			<div
				class="border-surface-content/10 bg-surface-100 w-[400px] flex-none overflow-y-auto border-l p-6"
			>
				<div class="mb-4 flex items-center justify-between">
					<h2 class="text-surface-content text-lg font-semibold">Run Details</h2>
					<button
						class="text-surface-content/50 hover:text-surface-content text-sm"
						on:click={deselectRun}
					>
						Close
					</button>
				</div>

				<div class="text-surface-content/50 mb-4 font-mono text-xs">
					{selectedRun.run_id}
				</div>

				<div class="space-y-4">
					<!-- Status -->
					<div>
						<span
							class="rounded px-2 py-0.5 text-xs font-medium {statusColour(selectedRun.status)}"
						>
							{selectedRun.status}
						</span>
					</div>

					<!-- Source -->
					<FollowingAnalysis runID={selectedRun.run_id} />
					{#if selectedRun.source_path}
						<div>
							<div class="text-surface-content/70 mb-1 block text-sm font-medium">Source</div>
							<div
								class="text-surface-content bg-surface-200 rounded px-3 py-2 font-mono text-xs break-all"
							>
								{selectedRun.source_path}
							</div>
						</div>
					{/if}

					<!-- Core fields -->
					<dl class="text-sm">
						<div class="flex justify-between py-1">
							<dt class="text-surface-content/60">Sensor</dt>
							<dd class="text-surface-content font-mono text-xs">{selectedRun.sensor_id}</dd>
						</div>
						<div class="flex justify-between py-1">
							<dt class="text-surface-content/60">Duration</dt>
							<dd class="text-surface-content">{formatDuration(selectedRun.duration_secs)}</dd>
						</div>
						{#if selectedRun.completed_at}
							<div class="flex justify-between py-1">
								<dt class="text-surface-content/60">Completed</dt>
								<dd class="text-surface-content">{formatDate(selectedRun.completed_at)}</dd>
							</div>
						{/if}
						{#if selectedRun.processing_time_ms}
							<div class="flex justify-between py-1">
								<dt class="text-surface-content/60">Processing</dt>
								<dd class="text-surface-content">
									{(selectedRun.processing_time_ms / 1000).toFixed(1)}s
								</dd>
							</div>
						{/if}
						{#if selectedRun.total_frames}
							<div class="flex justify-between py-1">
								<dt class="text-surface-content/60">Frames</dt>
								<dd class="text-surface-content">
									{selectedRun.total_frames.toLocaleString()}
								</dd>
							</div>
						{/if}
						{#if selectedRun.total_clusters}
							<div class="flex justify-between py-1">
								<dt class="text-surface-content/60">Clusters</dt>
								<dd class="text-surface-content">
									{selectedRun.total_clusters.toLocaleString()}
								</dd>
							</div>
						{/if}
						{#if selectedRun.frame_start_ns}
							<div class="flex justify-between py-1">
								<dt class="text-surface-content/60">Frame Start</dt>
								<dd class="text-surface-content text-right">
									{formatNsDate(selectedRun.frame_start_ns)}
								</dd>
							</div>
						{/if}
						{#if selectedRun.frame_end_ns}
							<div class="flex justify-between py-1">
								<dt class="text-surface-content/60">Frame End</dt>
								<dd class="text-surface-content text-right">
									{formatNsDate(selectedRun.frame_end_ns)}
								</dd>
							</div>
						{/if}
					</dl>

					{#if selectedRun.error_message}
						<div class="rounded bg-red-50 px-3 py-2 text-xs text-red-600">
							{selectedRun.error_message}
						</div>
					{/if}

					<!-- Clip info -->
					<div>
						<div class="text-surface-content/70 mb-1 flex justify-between text-sm font-medium">
							<span>Clip</span>
							{#if scene}
								<!-- eslint-disable svelte/no-navigation-without-resolve -->
								<a href={clipHref(scene)} class="text-primary text-xs font-normal hover:underline">
									Open clip →
								</a>
								<!-- eslint-enable svelte/no-navigation-without-resolve -->
							{/if}
						</div>
						{#if scene}
							<dl class="text-sm">
								<div class="flex justify-between py-1">
									<dt class="text-surface-content/60">Description</dt>
									<dd class="text-surface-content">{scene.description || '-'}</dd>
								</div>
								<div class="flex justify-between py-1">
									<dt class="text-surface-content/60">Capture</dt>
									<dd class="text-surface-content font-mono text-xs break-all">
										{scene.files?.map((capture) => capture.pcap_file).join(', ')}
									</dd>
								</div>
								{#if scene.pcap_start_secs != null}
									<div class="flex justify-between py-1">
										<dt class="text-surface-content/60">Start</dt>
										<dd class="text-surface-content">{scene.pcap_start_secs}s</dd>
									</div>
								{/if}
								{#if scene.pcap_duration_secs != null}
									<div class="flex justify-between py-1">
										<dt class="text-surface-content/60">Duration</dt>
										<dd class="text-surface-content">{scene.pcap_duration_secs}s</dd>
									</div>
								{/if}
							</dl>
						{:else}
							<p class="text-surface-content/50 text-sm">No clip found for this run</p>
						{/if}
					</div>

					{#if selectedComparison && selectedComparison.kind !== 'unknown'}
						<div>
							<div class="text-surface-content/70 mb-1 block text-sm font-medium">
								Against the clip's recommended parameters
							</div>
							{#if selectedComparison.kind === 'recommended'}
								<p class="text-sm text-green-700">The recommended set.</p>
							{:else}
								<ul class="space-y-1 text-xs">
									{#each selectedComparison.differences as difference (difference.key)}
										<li>
											<code class="text-surface-content">{difference.key}</code>
											<span class="text-surface-content/70">
												{difference.run ?? '(unset)'}, recommended {difference.recommended ??
													'(unset)'}
											</span>
										</li>
									{/each}
								</ul>
							{/if}
						</div>
					{/if}

					{#if selectedRun.run_config_id || selectedRun.requested_param_set_id}
						<div>
							<div class="text-surface-content/70 mb-1 block text-sm font-medium">
								Immutable Config
							</div>
							<dl class="text-sm">
								{#if selectedRun.run_config_id}
									<div class="flex justify-between py-1">
										<dt class="text-surface-content/60">Run Config</dt>
										<dd class="text-surface-content font-mono text-xs">
											{shortID(selectedRun.run_config_id)}
										</dd>
									</div>
								{/if}
								{#if selectedRun.param_set_id}
									<div class="flex justify-between py-1">
										<dt class="text-surface-content/60">Param Set</dt>
										<dd class="text-surface-content font-mono text-xs">
											{shortID(selectedRun.param_set_id)}
										</dd>
									</div>
								{/if}
								{#if selectedRun.requested_param_set_id}
									<div class="flex justify-between py-1">
										<dt class="text-surface-content/60">Requested</dt>
										<dd class="text-surface-content font-mono text-xs">
											{shortID(selectedRun.requested_param_set_id)}
										</dd>
									</div>
								{/if}
								{#if selectedRun.config_hash}
									<div class="flex justify-between py-1">
										<dt class="text-surface-content/60">Config Hash</dt>
										<dd
											class="text-surface-content font-mono text-xs"
											title={selectedRun.config_hash}
										>
											{shortDigest(selectedRun.config_hash)}
										</dd>
									</div>
								{/if}
								{#if selectedRun.params_hash}
									<div class="flex justify-between py-1">
										<dt class="text-surface-content/60">Params Hash</dt>
										<dd
											class="text-surface-content font-mono text-xs"
											title={selectedRun.params_hash}
										>
											{shortDigest(selectedRun.params_hash)}
										</dd>
									</div>
								{/if}
								{#if selectedRun.schema_version}
									<div class="flex justify-between py-1">
										<dt class="text-surface-content/60">Schema</dt>
										<dd class="text-surface-content font-mono text-xs">
											{selectedRun.schema_version}
										</dd>
									</div>
								{/if}
								{#if selectedRun.build_version}
									<div class="flex justify-between py-1">
										<dt class="text-surface-content/60">Build</dt>
										<dd class="text-surface-content font-mono text-xs">
											{selectedRun.build_version}
											{#if selectedRun.build_git_sha}
												@{shortID(selectedRun.build_git_sha)}
											{/if}
										</dd>
									</div>
								{/if}
							</dl>
						</div>
					{/if}

					<!-- Track summary & labelling -->
					<div>
						<div class="text-surface-content/70 mb-1 block text-sm font-medium">Tracks</div>
						{#if tracksLoading}
							<p class="text-surface-content/50 text-sm">Loading tracks...</p>
						{:else}
							<dl class="text-sm">
								<div class="flex justify-between py-1">
									<dt class="text-surface-content/60">Total</dt>
									<dd class="text-surface-content">{runTracks.length}</dd>
								</div>
								<div class="flex justify-between py-1">
									<dt class="text-surface-content/60">Confirmed</dt>
									<dd class="text-surface-content">
										{runTracks.filter((t) => t.track_state === 'confirmed').length}
									</dd>
								</div>
								{#if labellingProgress}
									<div class="flex justify-between py-1">
										<dt class="text-surface-content/60">Labelled</dt>
										<dd class="text-surface-content">
											{labellingProgress.labelled}/{labellingProgress.total}
											({labellingProgress.progress_pct.toFixed(0)}%)
										</dd>
									</div>
									{#if Object.keys(labellingProgress.by_class).length > 0}
										<div class="mt-2">
											<dt class="text-surface-content/60 mb-1 text-xs">Labels</dt>
											<div class="flex flex-wrap gap-1">
												{#each Object.entries(labellingProgress.by_class) as [cls, count] (cls)}
													<span
														class="bg-surface-200 text-surface-content rounded px-2 py-0.5 text-xs"
													>
														{cls}: {count}
													</span>
												{/each}
											</div>
										</div>
									{/if}
								{/if}
							</dl>

							<!-- Track List with Delete buttons -->
							{#if runTracks.length > 0}
								<div class="mt-4">
									<dt class="text-surface-content/70 mb-2 text-sm font-medium">
										Track List ({runTracks.length})
									</dt>
									<div class="bg-surface-200 max-h-[300px] space-y-1 overflow-y-auto rounded p-2">
										{#each runTracks as track (track.track_id)}
											<div
												class="bg-surface-100 flex items-center justify-between rounded px-2 py-1.5 text-xs"
											>
												<div class="flex-1">
													<span class="text-surface-content/70 font-mono">
														{track.track_id.substring(0, 12)}
													</span>
													<span
														class="text-surface-content/50 ml-2 rounded px-1.5 py-0.5 text-[10px] {track.track_state ===
														'confirmed'
															? 'bg-green-100 text-green-700'
															: 'bg-gray-100 text-gray-700'}"
													>
														{track.track_state}
													</span>
												</div>
												<button
													type="button"
													class="text-surface-content/40 ml-2 rounded px-1.5 py-0.5 text-xs transition-colors hover:bg-red-50 hover:text-red-600"
													on:click={() =>
														selectedRun && handleDeleteTrack(selectedRun.run_id, track.track_id)}
													title="Delete track"
												>
													Delete
												</button>
											</div>
										{/each}
									</div>
								</div>
							{/if}

							<!-- Link to tracks view -->
							<div class="pt-3">
								<!-- eslint-disable svelte/no-navigation-without-resolve -->
								<a
									href={tracksHref(selectedRun, scene)}
									class="bg-primary text-primary-content inline-block rounded px-3 py-1.5 text-sm font-medium transition-opacity hover:opacity-90"
								>
									View Tracks
								</a>
							</div>
						{/if}
					</div>

					{#if selectedRun.execution_config}
						<details>
							<summary class="text-surface-content/70 cursor-pointer text-sm font-medium">
								Exact Execution Config
							</summary>
							<pre
								class="bg-surface-200 text-surface-content mt-2 max-h-[300px] overflow-auto rounded p-3 font-mono text-xs">{JSON.stringify(
									selectedRun.execution_config,
									null,
									2
								)}</pre>
						</details>
					{/if}
				</div>
			</div>
		{/if}
	</div>
</main>
