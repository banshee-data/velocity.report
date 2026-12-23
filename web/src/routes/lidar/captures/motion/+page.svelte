<script lang="ts">
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import { getCaptureSessions, getCapturePeriods } from '#lib/api.js';
	import type { CaptureSession, MotionPeriod } from '#lib/types/captures.js';
	import { formatStamp } from '#lib/captures/timeline.js';
	import { activity, segment, stamp, type Activity } from '#lib/captures/motion.js';
	import MotionReview from '#lib/captures/MotionReview.svelte';

	import OdometryPicker from '#lib/captures/OdometryPicker.svelte';
	import type { Odometry } from '#lib/captures/routeFit.js';
	let odometry = $state.raw<Odometry>();
	let session = $state.raw<CaptureSession>();
	let periods = $state.raw<MotionPeriod[]>([]);
	let data = $state.raw<Activity[]>([]);
	let problem = $state(''),
		timelineError = $state(''),
		period = $state(''),
		attempt = $state(0);
	const id = $derived(page.url.searchParams.get('session') ?? '');
	const requested = $derived(page.url.searchParams.get('period') ?? '');
	const initial = $derived(Number(page.url.searchParams.get('t')) * 1000);
	let range = $state<{ start: number; end: number }>();
	const selected = $derived(periods.find((p) => p.period_id === period));
	$effect(() => {
		const source = id,
			choice = requested;
		const controller = new AbortController();
		range = undefined;
		session = undefined;
		periods = [];
		data = [];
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
				if (!controller.signal.aborted) data = rows;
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
					<select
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
					</select>
				{/if}
			</div>
			{#if problem}<p role="alert">{problem}</p>
			{:else if session}
				<OdometryPicker {session} bind:value={odometry} />
				{#if period && !selected}
					<p role="alert">
						This period has changed. Select the whole session or another motion segment.
					</p>
				{:else}
					{@const span = range ?? segment(session, selected)}
					{#if span.end <= span.start}<p role="alert">This segment has no usable time range.</p>
					{:else}
						{#if timelineError}<p role="alert">
								{timelineError} <button onclick={() => attempt++}>Retry timeline</button>
							</p>
						{:else if !data.length}<p role="status">
								Reading packet activity across {session.file_count} files… You can browse the scans while
								this runs.
							</p>{/if}
						{#key session.session_id + ':' + period + ':' + span.start + ':' + span.end}
							<MotionReview
								{odometry}
								{session}
								{span}
								{data}
								{initial}
								limited={!!range}
								changeRange={(value) => (range = value)}
							/>
						{/key}
					{/if}
				{/if}
			{:else}<p>Opening capture…</p>{/if}
		</div>
	</div>
</main>

<style>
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
