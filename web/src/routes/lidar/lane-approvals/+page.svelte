<script lang="ts">
	import { resolve } from '$app/paths';
	import { onMount } from 'svelte';
	import {
		gerardusAddress,
		getSiteGeojson,
		listSites,
		type GerardusSite
	} from '#lib/gerardus/client.js';
	import {
		laneApprovals,
		laneApprovalLabels,
		laneApprovalStatuses,
		type LaneApproval,
		type LaneApprovalStatus
	} from '#lib/gerardus/laneApprovals.js';

	type SiteReview = {
		site: GerardusSite;
		rows: LaneApproval[];
		issue?: string;
	};

	const colours: Record<LaneApprovalStatus, string> = {
		done: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
		pending: 'bg-amber-500/15 text-amber-800 dark:text-amber-200',
		rejected: 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
	};

	let address = $state('');
	let sites = $state<SiteReview[]>([]);
	let status = $state<LaneApprovalStatus | 'all'>('all');
	let search = $state('');
	let loading = $state(true);
	let issue = $state('');
	let listSkipped = $state(0);
	let request: AbortController | undefined;

	const counts = $derived.by(() => {
		const result: Record<LaneApprovalStatus, number> = { done: 0, pending: 0, rejected: 0 };
		for (const { rows } of sites) {
			for (const row of rows) result[row.status]++;
		}
		return result;
	});
	const incomplete = $derived(listSkipped + sites.filter((group) => group.issue).length);
	const visible = $derived.by(() => {
		const term = search.trim().toLowerCase();
		return sites
			.filter(({ site }) => `${site.label} ${site.l16}`.toLowerCase().includes(term))
			.map((group) => ({
				...group,
				rows: status === 'all' ? group.rows : group.rows.filter((row) => row.status === status)
			}))
			.filter((group) => status === 'all' || group.rows.length > 0 || group.issue);
	});

	async function readSite(
		base: string,
		site: GerardusSite,
		signal: AbortSignal
	): Promise<SiteReview> {
		try {
			const { features, skipped } = await getSiteGeojson(
				base,
				site.l16,
				['street_use', 'lane_proposals'],
				{ signal }
			);
			return {
				site,
				rows: laneApprovals(features),
				issue: skipped
					? `${skipped} site ${skipped === 1 ? 'feature' : 'features'} could not be read.`
					: undefined
			};
		} catch (error) {
			return {
				site,
				rows: [],
				issue: error instanceof Error ? error.message : 'Lane status could not be loaded.'
			};
		}
	}

	async function refresh() {
		request?.abort();
		const controller = new AbortController();
		request = controller;
		const { signal } = controller;
		loading = true;
		issue = '';
		listSkipped = 0;
		sites = [];
		const base = gerardusAddress();
		address = base;
		try {
			const list = await listSites(base, { signal });
			const ordered = list.sites.sort((a, b) => a.label.localeCompare(b.label));
			const groups: SiteReview[] = [];
			for (let start = 0; start < ordered.length && !signal.aborted; start += 4) {
				const batch = await Promise.all(
					ordered.slice(start, start + 4).map((site) => readSite(base, site, signal))
				);
				groups.push(...batch);
			}
			if (!signal.aborted) {
				sites = groups;
				listSkipped = list.skipped;
			}
		} catch (error) {
			if (!signal.aborted) issue = error instanceof Error ? error.message : 'Could not list sites.';
		} finally {
			if (!signal.aborted) loading = false;
		}
	}

	onMount(() => {
		void refresh();
		return () => request?.abort();
	});
</script>

<svelte:head>
	<title>Lane approvals — velocity.report</title>
</svelte:head>

<main id="main-content" class="vr-page">
	<div class="vr-toolbar">
		<header class="flex flex-wrap items-start justify-between gap-3">
			<div>
				<h1 class="text-surface-content text-2xl font-semibold">Lane approvals</h1>
				<p class="text-surface-content/65 mt-1 text-sm">
					Review status from Gerardus. Save lane approvals in VelocityVisualiser.
				</p>
			</div>
			<button
				type="button"
				class="bg-surface-200 hover:bg-surface-300 rounded-md px-3 py-2 text-sm"
				disabled={loading}
				onclick={() => void refresh()}
			>
				Refresh
			</button>
		</header>
	</div>

	<div class="mx-auto min-h-0 w-full max-w-6xl flex-1 space-y-5 overflow-y-auto p-4 sm:p-6">
		<div class="text-surface-content/65 flex flex-wrap justify-between gap-2 text-sm">
			<span>{address}</span>
			<a href={resolve('/settings')} class="text-primary hover:underline">Gerardus settings</a>
		</div>

		{#if loading}
			<p role="status" class="text-surface-content/65 text-sm">Loading lane status…</p>
		{:else if issue}
			<p role="alert" class="text-surface-content rounded-md bg-rose-500/10 p-3 text-sm">{issue}</p>
		{:else}
			<div
				class="grid grid-cols-1 gap-2 sm:grid-cols-3"
				role="group"
				aria-label="Filter by approval status"
			>
				{#each laneApprovalStatuses as key (key)}
					<button
						type="button"
						aria-pressed={status === key}
						class="border-surface-300 bg-surface-100 hover:bg-surface-200 flex items-center justify-between gap-2 rounded-lg border p-3 text-left text-sm sm:flex-col sm:items-start sm:p-4"
						class:ring-2={status === key}
						class:ring-primary={status === key}
						onclick={() => (status = status === key ? 'all' : key)}
					>
						<span class="rounded-full px-2 py-1 text-xs font-semibold {colours[key]}">
							{laneApprovalLabels[key]}
						</span>
						<span class="text-surface-content text-2xl font-semibold tabular-nums">
							{counts[key]}
						</span>
					</button>
				{/each}
			</div>

			<div class="flex flex-wrap items-end justify-between gap-2">
				<label class="text-surface-content/75 grid min-w-52 gap-1 text-sm">
					Find a site
					<input
						type="search"
						bind:value={search}
						placeholder="Name or site token"
						class="bg-surface-100 border-surface-300 text-surface-content rounded-md border px-3 py-2"
					/>
				</label>
				<p role="status" class="text-surface-content/65 text-sm">
					{visible.length} of {sites.length} sites
				</p>
				{#if status !== 'all'}
					<button
						type="button"
						class="text-primary text-sm hover:underline"
						onclick={() => (status = 'all')}
					>
						Show all statuses
					</button>
				{/if}
			</div>

			{#if incomplete}
				<p role="status" class="text-surface-content rounded-md bg-amber-500/10 p-3 text-sm">
					{incomplete}
					{incomplete === 1 ? 'site has' : 'sites have'} incomplete status. Totals use the available rows.
				</p>
			{/if}

			{#if visible.length === 0}
				<p class="text-surface-content/65 py-4 text-sm">No sites match these filters.</p>
			{/if}

			{#each visible as group (group.site.l16)}
				<section class="border-surface-300 bg-surface-100 overflow-hidden rounded-lg border">
					<header class="flex flex-wrap items-baseline justify-between gap-2 px-4 py-3">
						<h2 class="text-surface-content font-semibold">
							{group.site.label || group.site.l16}
						</h2>
						<a
							href={resolve(`/lidar/sites?site=${group.site.l16}`)}
							class="text-primary text-sm hover:underline"
						>
							Open site viewer
						</a>
					</header>
					{#if group.issue}
						<p class="text-surface-content/75 bg-amber-500/10 px-4 py-2 text-sm">{group.issue}</p>
					{/if}
					{#if group.rows.length}
						<div class="overflow-x-auto">
							<table
								class="w-full min-w-[32rem] text-left text-sm"
								aria-label={`Lanes at ${group.site.label || group.site.l16}`}
							>
								<thead class="bg-surface-200 text-surface-content/70">
									<tr>
										<th scope="col" class="px-4 py-2 font-medium">Lane</th>
										<th scope="col" class="px-3 py-2 font-medium">Status</th>
										<th scope="col" class="px-3 py-2 font-medium">Width</th>
										<th scope="col" class="px-3 py-2 font-medium">Proposal grade</th>
									</tr>
								</thead>
								<tbody class="divide-surface-300 divide-y">
									{#each group.rows as lane (lane.id)}
										<tr class="text-surface-content">
											<td class="px-4 py-2">
												{lane.label}
												<div class="text-surface-content/60 text-xs">
													{lane.id}{lane.detail ? ` · ${lane.detail}` : ''}
												</div>
											</td>
											<td class="px-3 py-2">
												<span
													class="inline-block rounded-full px-2 py-1 text-xs whitespace-nowrap {colours[
														lane.status
													]}"
												>
													{laneApprovalLabels[lane.status]}
												</span>
											</td>
											<td class="px-3 py-2 whitespace-nowrap">
												{lane.width ? `${lane.width} m` : '—'}
											</td>
											<td class="px-3 py-2 capitalize">{lane.grade || '—'}</td>
										</tr>
									{/each}
								</tbody>
							</table>
						</div>
					{:else if !group.issue}
						<p class="text-surface-content/60 border-surface-300 border-t px-4 py-2 text-sm">
							No lane proposals or saved lanes.
						</p>
					{/if}
				</section>
			{/each}
		{/if}
	</div>
</main>
