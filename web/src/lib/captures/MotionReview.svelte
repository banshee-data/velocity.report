<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import type { ReviewSession, Gap } from './motionSource';
	import { wrapDegrees } from '#lib/align/pose.js';
	import {
		clamp,
		cloud,
		draftKey,
		findStops,
		previewWindow,
		readDraft,
		serialise,
		stamp,
		validPosition,
		type Activity,
		type Anchor,
		type Cloud,
		type Span
	} from './motion';
	import { inRange } from './stations';
	import { chooseFit, outlinePicks, compareChecks, withEdges, type CrossingMode } from './outlines';
	import { crossingPicks } from './crossings';
	import CrossingPanel from './CrossingPanel.svelte';
	import ReviewQueue from './ReviewQueue.svelte';
	import RouteTimeline from './RouteTimeline.svelte';
	import CloudView from './CloudView.svelte';
	import { reviewRoute, type Odometry } from './routeFit';
	import GroundPanel from './GroundPanel.svelte';
	import { angledMount, detectGround, displayCloud, normal, type Mount } from './ground';
	import DriftPanel from './DriftPanel.svelte';
	import RouteMap from './RouteMap.svelte';

	let {
		odometry,
		session,
		gaps,
		span,
		data,
		initial,
		limited,
		changeRange
	}: {
		odometry?: Odometry;
		limited: boolean;
		changeRange: (value?: Span) => void;
		session: ReviewSession;
		gaps: Gap[];
		span: Span;
		data: Activity[];
		initial: number;
	} = $props();
	let ms = $state(untrack(() => clamp(Number.isFinite(initial) ? initial : 0, span)));
	let editRange = $state(false);
	let start = $state(untrack(() => span.start / 1000)),
		end = $state(untrack(() => span.end / 1000));
	let checkOnly = $state(false),
		useHeading = $state(false),
		revision = $state(0);
	let points = $state.raw<Anchor[]>([]);
	let lat = $state<number>(),
		lon = $state<number>(),
		heading = $state(0);
	let kind = $state<Anchor['kind']>('position'),
		label = $state('');
	let dirty = $state(false),
		notice = $state(''),
		storageIssue = $state('');
	let source = $state<'draft' | 'stations' | 'crossings'>();
	let modeChoice = $state<CrossingMode>();
	const outlineReview = $derived(odometry?.crossings?.outlines);
	const fitMode = $derived(chooseFit(outlineReview, modeChoice, span));
	const roadFit = $derived(withEdges(fitMode));
	const parkOnly = $derived(fitMode === 'park');
	const outlines = $derived(outlinePicks(outlineReview, span, fitMode));
	let routeMap: RouteMap;
	function seekCrossing(t: number, group?: string) {
		seek(t);
		const area = odometry?.crossings?.anchors.filter(
			(a) => a.ms >= span.start && a.ms <= span.end && (group ? a.group === group : a.ms === t)
		);
		const wall = outlines.find((p) => p.ms === t);
		if (wall) routeMap.focusCrossings([wall]);
		else if (area?.length) routeMap.focusCrossings(area);
	}
	const crossings = $derived(crossingPicks(odometry?.crossings, span, parkOnly));
	const stations = $derived(inRange(odometry?.stations, span));
	const suggestion = $derived(
		source ??
			(points.length || dirty
				? 'draft'
				: stations.length && chooseFit(outlineReview, undefined, span) === 'base'
					? 'stations'
					: 'crossings')
	);
	const available = $derived(
		crossings.length > 0 ||
			(!!outlineReview &&
				[
					outlineReview.strong,
					outlineReview.strict,
					outlineReview.exploratory,
					outlineReview.edges?.combined ?? [],
					outlineReview.edges?.conservative ?? [],
					outlineReview.edges?.model?.pins ?? []
				].some((set) => set.some((p) => p.ms >= span.start && p.ms <= span.end)))
	);
	const streets = $derived(available && suggestion === 'crossings');
	const automatic = $derived(stations.length > 0 && suggestion === 'stations');
	const displayed = $derived(
		automatic
			? stations
			: streets
				? [...crossings, ...outlines].sort((a, b) => a.ms - b.ms)
				: points
	);
	let mode = $state('auto'),
		scan = $state.raw<Cloud>(),
		error = $state(''),
		retry = $state(0);
	let level = $state(true);
	let saved = $state<Mount>();
	const ground = $derived(scan && detectGround(scan));
	const locked = $derived(angledMount(odometry?.normal, ground));
	const calibration = $derived(!locked && saved ? saved : undefined);
	const up = $derived(calibration ? normal(calibration) : odometry?.normal);
	const height = $derived(level && up ? (calibration?.height ?? ground?.height) : undefined);
	const mapped = $derived(level && up && scan ? displayCloud(scan, up, height ?? 0) : scan);
	const stops = $derived(findStops(data, span));
	const result = $derived.by(() => {
		void revision;
		if (!odometry) return;
		try {
			const fit = reviewRoute(odometry, span, displayed, stops);
			const original =
				streets && outlineReview && fitMode !== 'base' && !parkOnly
					? reviewRoute(odometry, span, crossings, stops).legs
					: undefined;
			const reference = (mode: 'strong' | 'combined') =>
				reviewRoute(
					odometry,
					span,
					[...crossings, ...outlinePicks(outlineReview, span, mode)].sort((a, b) => a.ms - b.ms),
					stops
				).legs;
			const baseline = original && roadFit ? reference('strong') : original;
			const mappedEdges = original && fitMode === 'inferred' ? reference('combined') : undefined;
			return { ...fit, baseline, mappedEdges, original: roadFit ? original : undefined, error: '' };
		} catch (e) {
			return {
				legs: [],
				baseline: undefined,
				original: undefined,
				mappedEdges: undefined,
				unmatched: [],
				error: e instanceof Error ? e.message : 'Route fit failed.'
			};
		}
	});
	const crossingLeg = $derived(result?.legs.find((l) => l.number === odometry?.crossings?.leg));
	const pairs = $derived(
		odometry?.crossings && result?.baseline
			? compareChecks(
					odometry.crossings,
					result.baseline.find((l) => l.number === odometry?.crossings?.leg),
					crossingLeg,
					result.original?.find((l) => l.number === odometry?.crossings?.leg),
					result.mappedEdges?.find((l) => l.number === odometry?.crossings?.leg)
				)
			: []
	);
	const stop = $derived(stops.find((s) => ms >= s.start && ms < s.end));
	const at = $derived(data[Math.floor(ms / 1000)]);
	const frame = $derived(
		previewWindow(
			ms,
			mode === 'auto' && stop ? stop : span,
			mode === 'dense' || (mode === 'auto' && !!stop)
		)
	);
	const pose = $derived(
		lat !== undefined && lon !== undefined && validPosition(lat, lon) && Number.isFinite(heading)
			? { lat, lon, headingDeg: wrapDegrees(heading) }
			: undefined
	);
	const current = $derived(points.find((p) => p.ms === ms));
	const role = (t: number) => (t === span.start ? 'Start' : t === span.end ? 'End' : '');
	const defaultKind = $derived(stop ? 'stop' : 'position');
	const displayKind = $derived(dirty || current ? kind : defaultKind);
	const key = $derived(draftKey(session, span));
	onMount(() => {
		try {
			const text = localStorage.getItem(key);
			if (text) {
				points = readDraft(text, session, span);
				seek(ms);
			}
		} catch {
			storageIssue = 'Could not restore this browser’s draft. Export your edits before leaving.';
		}
	});
	$effect(() => {
		const controller = new AbortController();
		const windowMs = frame,
			capture = session;
		scan = undefined;
		error = '';
		void retry;
		const timer = setTimeout(() => {
			void cloud(capture, windowMs, controller.signal)
				.then((value) => {
					if (!controller.signal.aborted) scan = value;
				})
				.catch((e) => {
					if (!controller.signal.aborted) error = e.message;
				});
		}, 110);
		return () => {
			clearTimeout(timer);
			controller.abort();
		};
	});
	function seek(t: number) {
		ms = clamp(t, span);
		const saved = points.find((p) => p.ms === ms);
		checkOnly = saved?.checkOnly ?? false;
		useHeading = saved?.useHeading ?? false;
		lat = saved?.lat;
		lon = saved?.lon;
		label = saved?.label ?? '';
		kind = saved?.kind ?? defaultKind;
		heading = saved?.headingDeg ?? heading;
		dirty = false;
		notice = '';
	}
	function pick(y: number, x: number, name?: string) {
		if (automatic || streets) {
			source = 'draft';
			seek(ms);
		}
		if (!dirty && !current) kind = defaultKind;
		lat = +y.toFixed(7);
		lon = +x.toFixed(7);
		if (name) {
			kind = 'intersection';
			label = name.slice(0, 100);
		}
		dirty = true;
	}
	function persist(next: Anchor[]) {
		points = next;
		try {
			localStorage.setItem(key, serialise(session, span, next));
			storageIssue = '';
		} catch {
			storageIssue = 'Browser storage unavailable. Export the draft before leaving.';
		}
	}
	function save() {
		if (!pose) return;
		const next = {
			...pose,
			ms,
			label: label.trim(),
			kind: displayKind,
			checkOnly,
			useHeading: useHeading && !checkOnly
		};
		persist([...points.filter((p) => p.ms !== ms), next].sort((a, b) => a.ms - b.ms));
		seek(ms);
	}
	function download() {
		const link = document.createElement('a');
		link.download = session.session_id + '-' + span.start + '-' + span.end + '-route.json';
		link.href = URL.createObjectURL(
			new Blob([serialise(session, span, points)], { type: 'application/json' })
		);
		link.click();
		setTimeout(() => URL.revokeObjectURL(link.href), 1000);
	}
	async function restore(file?: File) {
		if (!file) return;
		try {
			const loaded = readDraft(await file.text(), session, span);
			if (
				(points.length || dirty) &&
				!window.confirm('Replace the current draft with these positions?')
			)
				return;
			source = 'draft';
			persist(loaded);
			seek(loaded[0]?.ms ?? span.start);
		} catch (e) {
			notice = e instanceof Error ? e.message : 'Could not read this draft.';
		}
	}
</script>

<section class="card review">
	<div class="row transport">
		<button onclick={() => seek(span.start)}>Start</button>
		<button aria-label="Previous second" onclick={() => seek(ms - 1000)}>−1 s</button>
		<button aria-label="Previous sweep" onclick={() => seek(ms - 100)}>‹</button>
		<strong class="clock">{stamp(ms)}</strong>
		<button aria-label="Next sweep" onclick={() => seek(ms + 100)}>›</button>
		<button aria-label="Next second" onclick={() => seek(ms + 1000)}>+1 s</button>
		<button onclick={() => seek(span.end)}>End</button>
		<label>
			Jump to <input
				class="seconds"
				type="number"
				aria-label="Session seconds"
				step=".001"
				min={span.start / 1000}
				max={span.end / 1000}
				value={ms / 1000}
				onchange={(e) => {
					const v = e.currentTarget.valueAsNumber;
					if (Number.isFinite(v)) seek(v * 1000);
				}}
			/> s
		</label>
		{#if odometry}<button
				onclick={() => document.getElementById('motion-drift')?.scrollIntoView({ block: 'start' })}
			>
				Route & drift ↓
			</button>{/if}
		<button aria-expanded={editRange} onclick={() => (editRange = !editRange)}>Set range</button>
		{#if limited}<button onclick={() => changeRange()}>Reset range</button>{/if}
		<span class="push"></span>
		{#if role(ms)}<b>{role(ms)}</b>{/if}
		{#if at}
			<span class="tag" class:stop={!!stop}>
				{!at.packets
					? 'No packets'
					: at.gap
						? 'PCAP receipt gap'
						: stop
							? 'Possible stop'
							: at.match === null
								? 'Insufficient data'
								: 'In motion or changing'}
			</span>
			{#if at.match !== null}<span>{at.match}% stable</span>{/if}
		{/if}
	</div>
	{#if editRange}
		<div class="row transport">
			<label>
				From <input class="seconds" type="number" step=".001" bind:value={start} /> s
			</label><button onclick={() => (start = ms / 1000)}>Use cursor for start</button>
			<label>
				To <input class="seconds" type="number" step=".001" bind:value={end} /> s
			</label><button onclick={() => (end = ms / 1000)}>Use cursor for end</button>
			<button
				class="primary"
				disabled={!(
					start >= span.start / 1000 &&
					end <= span.end / 1000 &&
					Math.round(end * 1000) > Math.round(start * 1000)
				)}
				onclick={() =>
					changeRange({ start: Math.round(start * 1000), end: Math.round(end * 1000) })}
			>
				Review range
			</button>
			<span>Each range has its own draft. Export to keep a copy.</span>
		</div>
	{/if}
	<ReviewQueue
		{span}
		{gaps}
		{data}
		legs={result?.legs ?? []}
		unmatched={result?.unmatched ?? []}
		clock={session.binding.motion_clock}
		jump={(time) => {
			seekCrossing(time);
			document.getElementById('motion-cloud')?.scrollIntoView({ block: 'center' });
		}}
	/>
	<RouteTimeline legs={result?.legs} {span} {data} points={displayed} {stops} {ms} {seek} />
</section>
{#snippet stationReview()}
	{#if odometry?.stations}
		{@const review = odometry.stations}
		<section class="card station-summary">
			<div class="row">
				<h2>Gerardus stations</h2>
				<span>
					{review.references} reference scans · {review.sites} placed sites · {review.arms.length} searches
				</span>
				<span class="push"></span>
				{#if stations.length}
					<b>
						{stations.filter((p) => !p.checkOnly).length} anchors · {stations.filter(
							(p) => p.checkOnly
						).length} withheld
					</b>
					<button
						disabled={dirty}
						onclick={() => {
							source = automatic ? 'draft' : 'stations';
							seek(ms);
						}}
					>
						{automatic ? 'Show my draft' : 'Use station matches'}
					</button>
				{:else}
					<b>No confirmed stations in this range</b>
				{/if}
			</div>
			{#if automatic}
				<div class="row">
					{#each stations as p (p.site)}
						<button onclick={() => seek(p.ms)}>
							{stamp(p.ms)} · {p.label} · {p.state === 4 ? 'Registered' : 'Manual placement'} · {p.checkOnly
								? 'Withheld'
								: 'Anchor'}
						</button>
					{/each}
				</div>
			{/if}
			<details>
				<summary>Session search results · rejected matches stay off the map</summary>
				{#each review.arms as arm (arm)}
					<div class="row">
						<b>{arm.recipe === 'stations-high' ? 'High returns' : 'Above road'}</b>
						<span>
							{arm.sweeps} sweeps · {arm.checked} rechecked against all scans · {arm.repeated} repeated
							sites
						</span>
					</div>
					{#each arm.rejected as lead (lead)}
						<div class="row">
							<button
								disabled={lead.ms < span.start || lead.ms > span.end}
								onclick={() => seek(lead.ms)}
							>
								{stamp(lead.ms)}
							</button>
							<span>
								{lead.label} · {(lead.support * 100).toFixed(1)}% point support · {lead.reason ===
								'Weak second direction'
									? 'Most surfaces face the same way'
									: lead.reason}
							</span>
						</div>
					{/each}
				{/each}
			</details>
		</section>
	{/if}
{/snippet}
{#if !streets}{@render stationReview()}{/if}
{#if odometry?.crossings && available}
	{#if !streets}<div class="row switch">
			<b>Map crossings · review only</b>
			<button
				disabled={dirty}
				onclick={() => {
					source = 'crossings';
					seek(ms);
				}}
			>
				Use map crossings
			</button>
		</div>
	{:else}
		<CrossingPanel
			review={odometry.crossings}
			{span}
			leg={crossingLeg}
			{pairs}
			{outlines}
			{ms}
			seek={seekCrossing}
			draft={() => {
				source = 'draft';
				seek(ms);
			}}
			{fitMode}
			changeFit={(choice) => {
				modeChoice = choice;
			}}
		/>
	{/if}
{/if}
<div class="panes">
	<section class="card">
		<div class="row head">
			<h2 id="motion-cloud">Point cloud</h2>
			<span class="push"></span>
			<select aria-label="Scan window" bind:value={mode}>
				<option value="auto">Auto · {frame.end - frame.start} ms</option>
				<option value="single">100 ms · single</option><option value="dense">1 s · detail</option>
			</select>
		</div>
		<div class="viewport">
			<CloudView cloud={mapped} sensorHeight={height} />
			{#if !scan || !scan.xyz.length}
				<div class="status" role="status">
					{error ||
						(scan
							? scan.packets
								? 'No points in range'
								: 'No packets in this window'
							: 'Reading scan…')}
					{#if error}<button onclick={() => retry++}>Retry</button>{/if}
				</div>
			{/if}
		</div>
		<div class="row foot">
			<b>{scan ? (scan.xyz.length / 3).toLocaleString() : '—'} points</b>
			<span>{scan?.returns.toLocaleString() ?? '—'} returns</span>
			<span>{scan?.packets.toLocaleString() ?? '—'} packets</span>
			<span class="push"></span><span>{frame.start / 1000}–{frame.end / 1000} s</span>
		</div>
		<GroundPanel
			{ground}
			bind:saved
			{locked}
			up={odometry?.normal}
			storageKey={`motion-mount-v2:${session.sourceID}`}
			bind:enabled={level}
		/>
		<p>Auto combines up to one second at a possible stop. Motion can smear the preview.</p>
	</section>
	<section class="card">
		<div class="row head">
			<h2>Route map</h2>
			{#if up}<label
					title="Apply the session correction to both previews. Local slopes and motion remain uncertain."
				>
					<input type="checkbox" bind:checked={level} /> Level scan
				</label>{/if}
			<span class="push"></span><span class="tag">
				{result?.legs.some((l) => l.fit) ? 'Anchored · review only' : 'Manual · unverified'}
			</span>
		</div>
		<RouteMap
			bind:this={routeMap}
			legs={result?.legs}
			{ms}
			points={displayed}
			selected={automatic || streets ? undefined : pose}
			baseline={result?.baseline}
			roadFit={streets && roadFit}
			crossingsReview={streets ? odometry?.crossings : undefined}
			cloud={mapped}
			sensorHeight={height}
			{pick}
			{seek}
		/>
		{#if automatic || streets}
			<p>
				{streets ? 'Provisional crossings' : 'Gerardus stations'} · Select a map location to switch to
				your manual draft.
			</p>
		{:else}
			<form
				onsubmit={(e) => {
					e.preventDefault();
					save();
				}}
				oninput={() => {
					if (!dirty && !current) kind = defaultKind;
					dirty = true;
				}}
			>
				{#if pose}
					<div class="constraints">
						<label>
							<input type="checkbox" bind:checked={useHeading} disabled={checkOnly} /> Use known bearing
						</label>
						<label><input type="checkbox" bind:checked={checkOnly} /> Withhold for check</label>
					</div>
					<label class="bearing">
						Rotate scan<input
							aria-label="Sensor bearing"
							type="range"
							min="0"
							max="359.9"
							step="0.1"
							value={pose.headingDeg}
							oninput={(e) => (heading = e.currentTarget.valueAsNumber)}
						/>
						{pose.headingDeg.toFixed(1)}°
					</label>
				{/if}
				<label>
					Latitude<input
						type="number"
						step="any"
						min="-85"
						max="85"
						placeholder="Click map"
						bind:value={lat}
					/>
				</label>
				<label>
					Longitude<input
						type="number"
						step="any"
						min="-180"
						max="180"
						placeholder="Click map"
						bind:value={lon}
					/>
				</label>
				<label title="Sensor +Y clockwise from north">
					Heading °<input type="number" step="any" bind:value={heading} />
				</label>
				<label>
					Mark as<select
						value={displayKind}
						onchange={(e) => {
							kind = e.currentTarget.value as Anchor['kind'];
							dirty = true;
						}}
					>
						<option value="position">Position</option><option value="intersection">
							Intersection
						</option><option value="stop">Stop</option>
					</select>
				</label>
				<input
					class="name"
					placeholder="Street or note"
					aria-label="Street or note"
					maxlength="100"
					bind:value={label}
				/>
				<button class="primary" disabled={!pose}>
					{current ? 'Update' : 'Save'}
					{role(ms).toLowerCase() || 'point'}
				</button>
			</form>{/if}
		{#if dirty}<p>Unsaved placement. Save before moving to another time.</p>{/if}
	</section>
</div>
{#if streets}{@render stationReview()}{/if}
{#if result?.error}<p role="alert">{result.error}</p>
{:else if odometry && result}
	<DriftPanel
		{streets}
		{parkOnly}
		{fitMode}
		{pairs}
		{automatic}
		{odometry}
		{ms}
		{seek}
		legs={result.legs}
		unmatched={result.unmatched}
		refit={() => revision++}
	/>
{/if}
<section class="card draft">
	<div class="row">
		<h2>Route draft · {points.length}</h2>
		<span>Saved in this browser · Positions constrain SLAM unless withheld</span>
		<span class="push"></span>
		<label class="import">
			Import<input
				type="file"
				accept=".json"
				onchange={(e) => {
					void restore(e.currentTarget.files?.[0]);
					e.currentTarget.value = '';
				}}
			/>
		</label>
		<button disabled={!points.length} onclick={download}>Export JSON</button>
	</div>
	{#if notice || storageIssue}<p role="alert">{notice || storageIssue}</p>{/if}
	<div class="row picks">
		{#each points as p, i (p.ms)}
			<div class="pair" class:active={ms === p.ms}>
				<button
					onclick={() => {
						source = 'draft';
						seek(p.ms);
					}}
				>
					{i + 1} · {stamp(p.ms)} · {role(p.ms) || p.kind}{p.label ? ' / ' + p.label : ''}
				</button>
				<button
					aria-label={'Remove point ' + (i + 1)}
					onclick={() => {
						persist(points.filter((a) => a.ms !== p.ms));
						source = 'draft';
						if (ms === p.ms) seek(ms);
					}}
				>
					×
				</button>
			</div>
		{:else}
			<span>
				Choose Start, End or a time on the route. Place the sensor on the map, set the bearing of +Y
				clockwise from north and save.
			</span>
		{/each}
	</div>
</section>

<style>
	.switch {
		margin-top: 12px;
	}
	.station-summary {
		margin-top: 14px;
		font-size: 12px;
		color: #425672;
	}
	.station-summary summary {
		cursor: pointer;
		margin-top: 6px;
	}
	.station-summary details .row {
		margin-top: 6px;
	}
	.station-summary details button {
		font-variant-numeric: tabular-nums;
		min-width: 72px;
		color: #086467;
	}
	.station-summary details .row:has(b) {
		border-top: 1px solid #e3eaf2;
		padding-top: 8px;
	}
	.card {
		background: white;
		border: 1px solid #d6e0e9;
		border-radius: 11px;
		overflow: hidden;
		box-shadow: 0 2px 3px #142b4506;
		min-width: 0;
	}
	.panes {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 14px;
		margin: 14px 0;
		--pane-height: clamp(310px, 40vh, 550px);
	}
	.viewport {
		height: var(--pane-height);
		position: relative;
	}
	.status {
		position: absolute;
		top: 50%;
		left: 50%;
		transform: translate(-50%, -50%);
		color: white;
		max-width: 90%;
		text-align: center;
	}
	h2,
	b {
		color: #16334e;
		font-weight: 650;
	}
	h2 {
		font-size: 15px;
	}
	.review,
	.station-summary,
	.draft {
		padding: 12px 16px;
	}
	.row {
		display: flex;
		gap: 7px;
		align-items: center;
		flex-wrap: wrap;
		color: #4d647a;
		font-size: 12px;
	}
	.push {
		flex: 1;
	}
	.transport {
		padding-bottom: 10px;
		font-variant-numeric: tabular-nums;
	}
	.clock {
		font:
			600 17px ui-monospace,
			monospace;
		color: #112e49;
		min-width: 76px;
		text-align: center;
	}
	.tag {
		font-size: 12px;
		padding: 4px 8px;
		border-radius: 5px;
		background: #e3f3f3;
		color: #126460;
		font-weight: 600;
	}
	.stop {
		background: #fff1d0;
		color: #864607;
	}
	.head {
		padding: 10px 14px;
		height: 53px;
	}
	.foot {
		padding: 12px 14px;
	}
	p {
		margin: 0 14px 12px;
		font-size: 12px;
		line-height: 1.5;
		color: #50677d;
	}
	button,
	select,
	input,
	.import {
		font-size: 13px;
		color: #18374d;
		border: 1px solid #c3d1de;
		border-radius: 6px;
		padding: 6px 9px;
		cursor: pointer;
		background: white;
		line-height: 1.3;
		min-height: 32px;
	}
	button,
	.import {
		font-weight: 600;
	}
	button:hover,
	.import:hover {
		background: #eff6fa;
		border-color: #779bab;
	}
	input {
		cursor: text;
	}
	button:disabled {
		opacity: 0.5;
		cursor: default;
	}
	.primary {
		background: #087875;
		border-color: #087875;
		color: white;
	}
	.primary:hover {
		background: #065f5e;
	}
	.seconds {
		width: 92px;
	}
	.picks {
		margin-top: 10px;
	}
	.pair {
		display: flex;
		max-width: 100%;
	}
	.pair button {
		overflow-wrap: anywhere;
	}
	.pair button:first-child {
		border-radius: 6px 0 0 6px;
	}
	.pair button + button {
		border-left: none;
		border-radius: 0 6px 6px 0;
	}
	.active button {
		color: #006864;
		background: #def4f2;
	}
	form {
		display: grid;
		grid-template-columns: 1.2fr 1.2fr 0.85fr 1.1fr;
		gap: 8px;
		align-items: end;
		padding: 0 13px 12px;
		font-size: 12px;
	}
	form label,
	form input,
	form select {
		min-width: 0;
		width: 100%;
	}
	.constraints {
		grid-column: 1/-1;
		display: flex;
		flex-wrap: wrap;
		gap: 8px 16px;
	}
	.constraints label {
		width: auto;
	}
	.constraints input {
		width: auto;
		min-height: 0;
		vertical-align: middle;
		accent-color: #087875;
	}
	.bearing {
		display: flex;
		gap: 10px;
		align-items: center;
		grid-column: 1/-1;
		white-space: nowrap;
		font-variant-numeric: tabular-nums;
	}
	.bearing input {
		padding: 0;
		min-height: 18px;
		accent-color: #087875;
		cursor: ew-resize;
	}
	.name {
		grid-column: span 3;
	}
	.import {
		position: relative;
		overflow: hidden;
	}
	.import:focus-within {
		outline: 2px solid teal;
	}
	.import input {
		position: absolute;
		inset: 0;
		width: 100%;
		opacity: 0;
		cursor: pointer;
	}
	@media (max-width: 1100px) {
		form {
			grid-template-columns: 1fr 1fr;
		}
		.name {
			grid-column: span 1;
		}
	}
	@media (max-width: 890px) {
		.panes {
			grid-template-columns: 1fr;
		}
		.review,
		.station-summary,
		.draft {
			padding: 10px;
		}
		.transport {
			gap: 4px;
		}
		.transport button {
			padding: 5px 7px;
		}
		.head {
			height: auto;
		}
	}
</style>
