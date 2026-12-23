<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import type { CaptureSession } from '#lib/types/captures.js';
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
	import RouteTimeline from './RouteTimeline.svelte';
	import CloudView from './CloudView.svelte';
	import { levelPreview, reviewRoute, type Odometry } from './routeFit';
	import DriftPanel from './DriftPanel.svelte';
	import RouteMap from './RouteMap.svelte';

	let {
		odometry,
		session,
		span,
		data,
		initial,
		limited,
		changeRange
	}: {
		odometry?: Odometry;
		limited: boolean;
		changeRange: (value?: Span) => void;
		session: CaptureSession;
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
	let mode = $state('auto'),
		scan = $state.raw<Cloud>(),
		error = $state(''),
		retry = $state(0);
	let level = $state(true);
	const mapped = $derived(odometry && level && scan ? levelPreview(scan, odometry.normal) : scan);
	const stops = $derived(findStops(data, span));
	const result = $derived.by(() => {
		void revision;
		if (!odometry) return;
		try {
			return { ...reviewRoute(odometry, span, points, stops), error: '' };
		} catch (e) {
			return {
				legs: [],
				unmatched: [],
				error: e instanceof Error ? e.message : 'Route fit failed.'
			};
		}
	});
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
			source = session.session_id;
		scan = undefined;
		error = '';
		void retry;
		const timer = setTimeout(() => {
			void cloud(source, windowMs, controller.signal)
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
	<RouteTimeline legs={result?.legs} {span} {data} {points} {stops} {ms} {seek} />
</section>
<div class="panes">
	<section class="card">
		<div class="row head">
			<h2>Point cloud</h2>
			<span class="push"></span>
			<select aria-label="Scan window" bind:value={mode}>
				<option value="auto">Auto · {frame.end - frame.start} ms</option>
				<option value="single">100 ms · single</option><option value="dense">1 s · detail</option>
			</select>
		</div>
		<div class="viewport">
			<CloudView cloud={scan} />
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
		<p>
			Auto combines up to one second at a possible stop. Moving scans can smear. The view uses
			sensor axes without motion or tilt correction.
		</p>
	</section>
	<section class="card">
		<div class="row head">
			<h2>Route map</h2>
			{#if odometry}<label
					title="Project using the median road normal. Local slopes and deskew remain uncertain."
				>
					<input type="checkbox" bind:checked={level} /> Level scan
				</label>{/if}
			<span class="push"></span><span class="tag">
				{result?.legs.some((l) => l.fit) ? 'Anchored · review only' : 'Manual · unverified'}
			</span>
		</div>
		<RouteMap legs={result?.legs} {ms} {points} selected={pose} cloud={mapped} {pick} {seek} />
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
		</form>
		{#if dirty}<p>Unsaved placement. Save before moving to another time.</p>{/if}
	</section>
</div>
{#if result?.error}<p role="alert">{result.error}</p>
{:else if odometry && result}
	<DriftPanel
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
				<button onclick={() => seek(p.ms)}>
					{i + 1} · {stamp(p.ms)} · {role(p.ms) || p.kind}{p.label ? ' / ' + p.label : ''}
				</button>
				<button
					aria-label={'Remove point ' + (i + 1)}
					onclick={() => {
						persist(points.filter((a) => a.ms !== p.ms));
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
