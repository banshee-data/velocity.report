<script lang="ts">
	import {
		mdiBookOpenPageVariantOutline,
		mdiChartBoxOutline,
		mdiChartScatterPlot,
		mdiCog,
		mdiCubeOutline,
		mdiFileDocument,
		mdiFilmstrip,
		mdiGithub,
		mdiHarddisk,
		mdiHome,
		mdiMapMarker,
		mdiMapMarkerPath,
		mdiMonitorDashboard,
		mdiPlayCircleOutline,
		mdiSelection,
		mdiTagMultipleOutline,
		mdiVectorSquare
	} from '@mdi/js';
	import {
		AppBar,
		AppLayout,
		Button,
		NavItem,
		ThemeInit,
		ThemeSelect,
		Tooltip,
		settings
	} from 'svelte-ux';

	import { page } from '$app/state';
	import { gitRepoDocsUrl } from '#lib/docsUrl.js';
	import { discord } from '#lib/icons.js';
	import {
		capabilities,
		startCapabilitiesPolling,
		stopCapabilitiesPolling
	} from '#lib/stores/capabilities.js';
	import { onDestroy, onMount } from 'svelte';

	import './app.css';

	let { children } = $props();
	// Compute the documentation URL synchronously from the page URL so it retains
	// the current origin on a Pi, local development host, or Tailscale Serve.
	let docsUrl = $derived(gitRepoDocsUrl({ href: page.url.href }));
	// page.url is read-only in SvelteKit 3; svelte-ux's NavItem is typed for a
	// plain URL, though it only reads the pathname.
	let navUrl = $derived(new URL(page.url.href));

	// Start polling for capabilities on layout mount; stop on destroy.
	onMount(() => startCapabilitiesPolling());
	onDestroy(stopCapabilitiesPolling);

	settings({
		components: {
			AppLayout: {
				classes: {
					aside:
						'border-r border-surface-300/80 top-[var(--headerHeight)] h-[calc(100%-var(--headerHeight))] md:top-0',
					nav: 'bg-surface-100'
				}
			},
			AppBar: {
				classes:
					'bg-primary text-primary-content shadow-md z-[60] \
					[text-shadow:1px_1px_2px_var(--color-primary-400)]'
			},
			NavItem: {
				classes: {
					root: 'text-sm text-surface-content/70 pl-6 py-2 \
								hover:bg-surface-100/70 relative',
					active:
						'text-primary bg-surface-100 font-medium shadow-sm z-10\
						before:absolute before:bg-primary before:rounded-full \
						before:w-1 before:h-2/3 before:left-[6px]'
				}
			},
			Field: {
				labelPlacement: 'top'
			},
			Table: {
				classes: {
					table: 'w-full',
					thead: '',
					tbody: '',
					th: 'p-3 text-left font-medium text-surface-content/70',
					td: 'p-3'
				}
			}
		}
	});
</script>

<ThemeInit />

<a
	href="#main-content"
	class="focus:bg-primary focus:text-primary-content sr-only focus:not-sr-only focus:absolute focus:z-50 focus:p-4"
>
	Skip to main content
</a>

<AppLayout>
	<nav slot="nav">
		<NavItem text="Dashboard" icon={mdiHome} path="/app/" currentUrl={navUrl} />
		<NavItem text="Sites" icon={mdiMapMarker} path="/app/site" currentUrl={navUrl} />
		<NavItem text="Reports" icon={mdiFileDocument} path="/app/reports" currentUrl={navUrl} />
		{#if Object.values($capabilities.lidar).some((s) => s.enabled)}
			<!-- In the order the work runs (T1 of the LiDAR workflow design):
			     captures are cut into clips, clips are replayed as runs, a run's
			     windows are ranked and packed, runs are shown as tracks, packs are
			     reviewed and frozen on Labelling, and sweeps tune the parameters the
			     runs use. Status, where a replay or recording is started by hand,
			     comes first. The Sensor group holds what inspects the sensor and its
			     site rather than the dataset: the site viewer and the running grid's
			     regions and debug views. The clip locations page is reached from
			     Clips rather than listed here. -->
			<div role="group" aria-labelledby="nav-lidar">
				<div
					id="nav-lidar"
					class="text-surface-content/50 pt-4 pb-1 pl-6 text-xs font-semibold tracking-wide"
				>
					LiDAR
				</div>
				<NavItem
					text="Status"
					icon={mdiMonitorDashboard}
					path="/app/lidar/status"
					currentUrl={navUrl}
				/>
				<NavItem
					text="Captures"
					icon={mdiHarddisk}
					path="/app/lidar/captures"
					currentUrl={navUrl}
				/>
				<NavItem text="Clips" icon={mdiFilmstrip} path="/app/lidar/clips" currentUrl={navUrl} />
				<NavItem
					text="Runs"
					icon={mdiPlayCircleOutline}
					path="/app/lidar/runs"
					currentUrl={navUrl}
				/>
				<NavItem text="Windows" icon={mdiSelection} path="/app/lidar/windows" currentUrl={navUrl} />
				<NavItem
					text="Tracks"
					icon={mdiMapMarkerPath}
					path="/app/lidar/tracks"
					currentUrl={navUrl}
				/>
				<NavItem
					text="Labelling"
					icon={mdiTagMultipleOutline}
					path="/app/lidar/labelling"
					currentUrl={navUrl}
				/>
				<NavItem
					text="Sweeps"
					icon={mdiChartBoxOutline}
					path="/app/lidar/sweeps"
					currentUrl={navUrl}
				/>
			</div>
			<div role="group" aria-labelledby="nav-sensor">
				<div
					id="nav-sensor"
					class="text-surface-content/50 pt-4 pb-1 pl-6 text-xs font-semibold tracking-wide"
				>
					Sensor
				</div>
				<NavItem
					text="Site viewer"
					icon={mdiCubeOutline}
					path="/app/lidar/sites"
					currentUrl={navUrl}
				/>
				<NavItem
					text="Lane approvals"
					icon={mdiTagMultipleOutline}
					path="/app/lidar/lane-approvals"
					currentUrl={navUrl}
				/>
				<NavItem
					text="Regions"
					icon={mdiVectorSquare}
					path="/app/lidar/regions"
					currentUrl={navUrl}
				/>
				<NavItem
					text="Debug"
					icon={mdiChartScatterPlot}
					path="/app/lidar/debug"
					currentUrl={navUrl}
				/>
			</div>
		{/if}
		<NavItem
			text="SLAM route debug"
			icon={mdiMapMarkerPath}
			path="/app/lidar/slam"
			currentUrl={navUrl}
		/>
		<NavItem text="Settings" icon={mdiCog} path="/app/settings" currentUrl={navUrl} />
		<hr class="border-surface-300 my-2" aria-hidden="true" />
		<NavItem text="Docs" icon={mdiBookOpenPageVariantOutline} path={docsUrl} currentUrl={navUrl} />
	</nav>

	<AppBar title="velocity.report">
		<div slot="actions" class="flex items-center gap-2">
			<div class="border-primary-content/40 border-r pr-2">
				<ThemeSelect keyboardShortcuts />
			</div>

			<Tooltip title="Discord" placement="left" offset={2}>
				<Button
					icon={discord}
					href="https://discord.gg/XXh6jXVFkt"
					class="p-2"
					target="_blank"
					rel="noopener noreferrer"
				/>
			</Tooltip>

			<Tooltip title="View repo" placement="left" offset={2}>
				<Button
					icon={mdiGithub}
					href="https://github.com/banshee-data/velocity.report"
					class="p-2"
					target="_blank"
					rel="noopener noreferrer"
				/>
			</Tooltip>
		</div>
	</AppBar>

	{@render children?.()}
</AppLayout>
