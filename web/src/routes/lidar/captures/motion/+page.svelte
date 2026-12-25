<script lang="ts">
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import { getCaptureSessions, getCapturePeriods } from '#lib/api.js';
	import type { CaptureSession, MotionPeriod } from '#lib/types/captures.js';
	import { formatStamp } from '#lib/captures/timeline.js';
	import { activity, segment, stamp } from '#lib/captures/motion.js';
	import { bindSession, type MotionIndex, type Clock } from '#lib/captures/motionSource.js';
	import MotionReview from '#lib/captures/MotionReview.svelte';

	import OdometryPicker from '#lib/captures/OdometryPicker.svelte';
	import type { Odometry } from '#lib/captures/routeFit.js';
	let odometry = $state.raw<Odometry>();
	let session = $state.raw<CaptureSession>();
	let periods = $state.raw<MotionPeriod[]>([]);
	let index = $state.raw<MotionIndex>();
	const requestedClock = $derived(
		page.url.searchParams.getAll('clock').length > 1
			? 'invalid'
			: (page.url.searchParams.get('clock') ?? 'pcap')
	);
	const clock = $derived<Clock>(requestedClock === 'pandar' ? 'pandar' : 'pcap');
	const timeline = $derived(clock === 'pandar' ? index?.sensor : index);
	const bound = $derived.by(() => {
		if (!session || !index || requestedClock !== clock) return;
		try {
			return bindSession(session, index, clock);
		} catch {
			return;
		}
	});
	let problem = $state(''),
		timelineError = $state(''),
		period = $state(''),
		attempt = $state(0);
	const id = $derived(page.url.searchParams.get('session') ?? '');
	const requested = $derived(page.url.searchParams.get('period') ?? '');
	const initial = $derived(Number(page.url.searchParams.get('t')) * 1000);
	let range = $state<{ start: number; end: number }>();
	$effect(() => {
		if (requestedClock === 'pandar' && !requested) period = '';
		range = undefined;
	});
	const selected = $derived(periods.find((p) => p.period_id === period));
	$effect(() => {
		const source = id,
			choice = requested;
		const controller = new AbortController();
		range = undefined;
		session = undefined;
		periods = [];
		index = undefined;
		odometry = undefined;
		problem = '';
		timelineError = '';
		if (!source) {
			problem = 'Choose a capture session first.';
			return;
		}
		void Promise.all([getCaptureSessions(), getCapturePeriods(source)])
			.then(([sessions, result]) => {
				if (controller.signal.aborted) return;
				const s = sessions.find((s) => s.session_id === source);
				if (!s) throw new Error('Session not found. Check the capture volume and rescan.');
				periods = (result.periods ?? []).filter((p) => p.type === 'motion');
				period = choice;
				session = s;
			})
			.catch((e) => {
				if (!controller.signal.aborted) problem = e.message;
			});
		return () => controller.abort();
	});
	$effect(() => {
		const s = session;
		void attempt;
		if (!s) return;
		const controller = new AbortController();
		timelineError = '';
		void activity(s.session_id, controller.signal)
			.then((rows) => {
				if (!controller.signal.aborted) index = rows;
			})
			.catch((e) => {
				if (!controller.signal.aborted) timelineError = e.message;
			});
		return () => controller.abort();
	});
</script>

<svelte:head><title>Motion review · Captures</title></svelte:head>
<main id="main-content" class="vr-page">
	<div class="scroll">
		<div class="workspace">
			<a href={resolve('/lidar/captures')}>← Captures</a>
			<div class="heading">
				<h1>Motion review</h1>
				{#if session}
					<span>
						{session.label ? session.label + ' · ' : ''}{formatStamp(session.start_ns, true)} · {session.file_count}
						files
					</span>
					{#if clock === 'pcap'}<select
							aria-label="Motion segment"
							bind:value={period}
							onchange={() => (range = undefined)}
						>
							<option value="">Whole session · {stamp(segment(session).end)}</option>
							{#each periods as p (p.period_id)}
								<option value={p.period_id}>
									{p.label} · {stamp(segment(session, p).start)} – {stamp(segment(session, p).end)}
								</option>
							{/each}
						</select>{/if}
					{#if index}
						<nav aria-label="Motion clock">
							<!-- eslint-disable svelte/no-navigation-without-resolve -->
							<a
								href={resolve('/lidar/captures/motion') +
									'?session=' +
									encodeURIComponent(id) +
									'&clock=pcap'}
								aria-current={clock === 'pcap' ? 'page' : undefined}
							>
								PCAP receipt
							</a>
							{#if index.sensor}<a
									href={resolve('/lidar/captures/motion') +
										'?session=' +
										encodeURIComponent(id) +
										'&clock=pandar'}
									aria-current={clock === 'pandar' ? 'page' : undefined}
								>
									Pandar elapsed
								</a>{:else}<span>Sensor clock unavailable</span>{/if}
							<!-- eslint-enable svelte/no-navigation-without-resolve -->
						</nav>{/if}
				{/if}
			</div>
			{#if problem}<p role="alert">{problem}</p>
			{:else if session}
				{#if timelineError}<p role="alert">
						{timelineError} <button onclick={() => attempt++}>Retry timeline</button>
					</p>
				{:else if !index}<p role="status">
						Checking capture hashes and clocks across {session.file_count} files…
					</p>
				{:else if !bound || !timeline}<p role="alert">
						Recording or time axis unavailable. Choose PCAP receipt or rescan the recording.
					</p>
				{:else}
					{#key bound.sourceID}
						<div class="evidence">
							<b>
								{clock === 'pandar'
									? 'Pandar elapsed · sensor calendar is not UTC'
									: 'PCAP receipt · historical fit clock'}
							</b>
							<span>{bound.file_count} files hashed · {index.gap_count} PCAP timing flags</span>
							{#if index.pandar_timing}<span>
									Sensor cadence {index.pandar_timing.min_sensor_us}–{index.pandar_timing
										.max_sensor_us} µs · {index.pandar_timing.packets.toLocaleString()} packets
								</span>{/if}
						</div>
						<OdometryPicker session={bound} bind:value={odometry} />
						{#if period && (!selected || clock !== 'pcap')}
							<p role="alert">
								Periods use the receipt clock. Select a valid segment or reopen the whole session.
							</p>
						{:else}
							{@const span = range ?? segment(bound, selected)}
							{#if span.end <= span.start}<p role="alert">This segment has no usable time range.</p>
							{:else}
								{#key period + ':' + span.start + ':' + span.end + ':' + initial}
									<MotionReview
										odometry={odometry?.source === bound.binding ? odometry : undefined}
										session={bound}
										{span}
										data={timeline.activity}
										gaps={index.receipt_gaps ?? []}
										{initial}
										limited={!!range}
										changeRange={(value) => (range = value)}
									/>
								{/key}
							{/if}
						{/if}
					{/key}
				{/if}
			{:else}<p>Opening capture…</p>{/if}
		</div>
	</div>
</main>

<style>
	nav,
	.evidence {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 8px;
		font-size: 12px;
	}
	nav a {
		padding: 5px 8px;
		border-radius: 5px;
		color: #245272;
	}
	nav a[aria-current] {
		background: #115b60;
		color: white;
	}
	.evidence {
		color: #415c71;
		margin: 8px 0;
	}

	.scroll {
		overflow: auto;
		flex: 1;
		background: #f3f6fa;
	}
	.workspace {
		max-width: 1550px;
		margin: 0 auto;
		background: #f3f6fa;
		color: #162e45;
		padding: 16px 22px 32px;
		border-radius: 10px;
		font-size: 14px;
	}
	a,
	button {
		color: #006d69;
		font-weight: 600;
		cursor: pointer;
		font-size: 13px;
	}
	.heading {
		display: flex;
		align-items: center;
		gap: 5px 16px;
		flex-wrap: wrap;
		margin: 4px 0 12px;
	}
	h1 {
		font-size: 25px;
		letter-spacing: -0.6px;
		font-weight: 700;
	}
	span {
		color: #4b6278;
		font-size: 13px;
	}
	select {
		margin-left: auto;
		padding: 7px 10px;
		background: white;
		border: 1px solid #c1cfdc;
		border-radius: 7px;
		max-width: 100%;
	}
	p {
		padding: 8px 0;
	}
	[role='alert'] {
		color: #98283f;
	}
	@media (max-width: 700px) {
		.workspace {
			padding: 10px;
		}
		select {
			width: 100%;
		}
	}
</style>
