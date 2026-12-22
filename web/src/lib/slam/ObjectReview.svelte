<script lang="ts">
	import {
		categories,
		seedCloud,
		type Candidate,
		type Kind,
		type ObjectReport
	} from './object-review.js';
	import type { Point2 } from './route-debug.js';

	let { reports }: { reports: { name: string; report: ObjectReport }[] } = $props();
	let pass = $state(0);
	let index = $state(0);
	let category = $state<Kind | ''>('');
	let showSeed = $state(false);
	let linked = $state(false);
	let selected = $state.raw<Candidate>();
	let canvas: HTMLCanvasElement;
	const report = $derived(reports[pass].report);
	const block = $derived(report.blocks[index]);
	const middle = $derived(report.samples.find((sample) => sample.t_s === block.t_s));
	const shifts = $derived(
		category === 'pole' || category === 'tree' ? report.inventory_shift_8m?.[category] : undefined
	);
	const groundErrors = $derived(
		report.samples
			.filter((s) => s.check_error_m !== undefined)
			.map((s) => Math.abs(s.check_error_m!))
			.sort((a, b) => a - b)
	);
	const objects = $derived(
		report.objects.filter((o) => (!category || category === o.kind) && (!linked || o.reference))
	);
	const visible = $derived(objects.filter((o) => o.t_s === block.t_s));
	const totals = $derived(
		report.blocks.reduce(
			(sum, b) => ({
				before: sum.before + b.audit.before,
				after: sum.after + b.audit.after,
				count: sum.count + b.audit.test
			}),
			{ before: 0, after: 0, count: 0 }
		)
	);
	const share = (n: number, total: number) => (total ? ((100 * n) / total).toFixed(1) + '%' : '—');
	const kinds = Object.keys(categories) as Kind[];

	function jump(obj: Candidate) {
		selected = obj;
		index = report.blocks.findIndex((b) => b.t_s === obj.t_s);
	}
	function changeBlock(i: number) {
		selected = undefined;
		index = i;
	}
	$effect(() => {
		const ctx = canvas.getContext('2d');
		if (!ctx) return;
		const pixel = ([x, y]: number[]): Point2 => [
			450 + (x - block.xy[0]) * 10,
			400 - (y - block.xy[1]) * 10
		];
		function line(a: number[], b: number[], colour: string, width: number) {
			if (!ctx) return;
			ctx.strokeStyle = colour;
			ctx.lineWidth = width;
			ctx.beginPath();
			ctx.moveTo(...pixel(a));
			ctx.lineTo(...pixel(b));
			ctx.stroke();
		}
		ctx.fillStyle = '#10212c';
		ctx.fillRect(0, 0, 900, 800);
		for (let i = -40; i <= 40; i += 10) {
			ctx.fillStyle = '#233a46';
			ctx.fillRect(450 + i * 10, 0, 1, 800);
			ctx.fillRect(0, 400 + i * 10, 900, 1);
		}
		ctx.fillStyle = '#8aa6b6';
		ctx.font = '16px system-ui';
		ctx.fillText('N ↑', 22, 34);
		ctx.fillText('10 m', 24, 766);
		ctx.fillRect(24, 780, 100, 2);
		for (const face of block.faces) line(face.ends[0], face.ends[1], '#dfebf5', 2);
		ctx.fillStyle = '#4fc3ef';
		for (const p of showSeed ? seedCloud(block) : block.cloud) ctx.fillRect(...pixel(p), 3, 3);
		for (const sample of report.samples) {
			ctx.fillStyle = '#7693a6';
			ctx.fillRect(...pixel(sample.p_m), 3, 3);
		}
		for (const obj of visible) {
			const colour = categories[obj.kind].colour;
			ctx.fillStyle = colour;
			for (const p of obj.points) ctx.fillRect(...pixel(p), 2, 2);
			if (obj.reference_xy) {
				line(obj.xy, obj.reference_xy, '#fffbcc', 1.8);
				ctx.strokeStyle = '#fffbcc';
				ctx.strokeRect(...(pixel(obj.reference_xy).map((v) => v - 3) as Point2), 6, 6);
			}
			ctx.save();
			ctx.translate(...pixel(obj.xy));
			ctx.rotate((-obj.angle_deg * Math.PI) / 180);
			ctx.lineWidth = 2.5;
			ctx.strokeStyle = colour;
			ctx.fillStyle = colour + '44';
			ctx.beginPath();
			if (obj.kind === 'parked-car')
				ctx.rect(-obj.span_m[0] * 5, -obj.span_m[1] * 5, obj.span_m[0] * 10, obj.span_m[1] * 10);
			else ctx.arc(0, 0, obj.kind === 'tree' ? 7 : 4, 0, Math.PI * 2);
			ctx.stroke();
			ctx.fill();
			if (obj === selected) {
				ctx.strokeStyle = '#fff';
				ctx.beginPath();
				ctx.arc(0, 0, Math.max(14, obj.span_m[0] * 6), 0, Math.PI * 2);
				ctx.stroke();
			}
			ctx.restore();
		}
		ctx.fillStyle = '#fff';
		ctx.beginPath();
		ctx.arc(450, 400, 5, 0, Math.PI * 2);
		ctx.fill();
	});
</script>

<section class="space-y-4" aria-label="Motion pass review">
	<div class="flex flex-wrap items-center gap-4 text-sm">
		<label>
			Pass
			<select
				value={pass}
				onchange={(event) => {
					pass = Number(event.currentTarget.value);
					changeBlock(0);
				}}
			>
				{#each reports as item, i (item)}<option value={i}>{item.name}</option>{/each}
			</select>
		</label>
		<strong>Review only</strong>
		{#if report.source.straight_body_course}
			<span>Travel from sensor +X {report.source.straight_body_course.mean_deg.toFixed(2)}°</span>
		{/if}
		<span>
			End seed {report.seed_state.replace('REGISTRATION_STATE_', '').toLowerCase()} · route yaw {report.yaw_correction_deg.toFixed(
				2
			)}°
		</span>
		<span>
			Held-out wall returns within 0.5 m · {share(totals.before, totals.count)} → {share(
				totals.after,
				totals.count
			)}
		</span>
		{#if groundErrors.length}
			<span>
				Ground check p95 · {groundErrors[Math.ceil(groundErrors.length * 0.95) - 1].toFixed(2)} m over
				{groundErrors.length} sweeps
			</span>
		{/if}
		{#if report.source.seed_shift_m}
			<strong>
				Alternative seed · E/N {report.source.seed_shift_m.map((n) => n.toFixed(1)).join(' / ')} m
			</strong>
		{/if}
	</div>
	{#if report.endpoint_distance_m}
		<div class="rounded-lg border p-3 text-sm">
			Endpoint separation from site references · start {report.endpoint_distance_m.start?.toFixed(
				1
			) ?? 'unknown'}{report.endpoint_distance_m.start !== undefined ? ' m' : ''}
			· end {report.endpoint_distance_m.end?.toFixed(1) ?? 'unknown'}{report.endpoint_distance_m
				.end !== undefined
				? ' m'
				: ''}
			{#if Math.max(report.endpoint_distance_m.start ?? 0, report.endpoint_distance_m.end ?? 0) > 25}
				<strong>
					Large discrepancy. Check the street and capture limits before using this placement.
				</strong>
			{/if}
		</div>
	{/if}
	<div class="grid gap-4 lg:grid-cols-[minmax(0,1.7fr)_minmax(18rem,1fr)]">
		<div class="min-w-0 space-y-3">
			<div class="flex flex-wrap items-center justify-between gap-2 text-sm">
				<strong>
					{block.t_s.toFixed(1)} s · tilt {block.tilt_deg.toFixed(1)}° · {block.fit?.status ??
						'insufficient support'}
				</strong>
				<label>
					<input type="checkbox" bind:checked={showSeed} /> Wall points before local fit
				</label>
			</div>
			<p class="text-sm">
				Submap within 0.5 m · {share(block.audit.before, block.audit.test)} → {share(
					block.audit.after,
					block.audit.test
				)}
				{#if middle?.nearest_street}
					· Nearest centreline {middle.nearest_street} ({middle.centreline_m?.toFixed(1)} m){/if}
			</p>
			<canvas
				bind:this={canvas}
				width="900"
				height="800"
				class="w-full rounded-lg"
				aria-label="North-up submap with footprint edges, wall returns and object candidates"
			></canvas>
			<div class="flex gap-3">
				<button disabled={!index} onclick={() => changeBlock(index - 1)}>Previous</button>
				<input
					class="min-w-0 flex-1"
					aria-label="Submap"
					type="range"
					min="0"
					max={report.blocks.length - 1}
					value={index}
					oninput={(e) => changeBlock(Number(e.currentTarget.value))}
				/>
				<button
					disabled={index === report.blocks.length - 1}
					onclick={() => changeBlock(index + 1)}
				>
					Next
				</button>
			</div>
			<p class="text-sm">
				Blue points are sampled wall returns. White lines show matched footprints. Squares mark
				nearby inventory records.
			</p>
		</div>
		<div class="space-y-3">
			<div class="flex flex-wrap gap-2">
				{#each kinds as kind (kind)}
					<button
						aria-pressed={category === kind}
						onclick={() => {
							category = category === kind ? '' : kind;
							selected = undefined;
						}}
					>
						<span style:color={categories[kind].colour}>●</span>
						{categories[kind].label}
						{report.objects.filter((o) => o.kind === kind).length}
					</button>
				{/each}
			</div>
			<label class="text-sm">
				<input type="checkbox" bind:checked={linked} onchange={() => (selected = undefined)} /> With assigned
				nearby records only
			</label>
			<p class="text-sm">{visible.length} in this submap · {objects.length} across the pass</p>
			{#if shifts}
				<p class="text-sm">
					{objects.filter((o) => o.reference).length} nearby records · 8 m shifts E/W/N/S
					{shifts.east}/{shifts.west}/{shifts.north}/{shifts.south}. Proximity alone cannot verify
					identity. An unlinked candidate may have another nearby record; this is not a recall
					measure.
				</p>
			{/if}
			{#if selected}
				<div class="rounded-lg border p-3 text-sm">
					<strong>{selected.kind} candidate</strong>
					<p>
						{selected.returns} returns · {selected.views} sweeps over {selected.duration_s.toFixed(
							1
						)} s
					</p>
					<p>{selected.span_m.map((v) => v.toFixed(2)).join(' × ')} m observed</p>
					<p>Centre shift between halves · {selected.split_shift_m.toFixed(2)} m</p>
					{#if selected.reference_label}<p>Nearby inventory · {selected.reference_label}</p>{/if}
					{#if selected.reference}<p>
							{selected.reference} · {selected.distance_m?.toFixed(2)} m away
						</p>{/if}
				</div>
			{/if}
			<div class="max-h-[50vh] space-y-1 overflow-auto" aria-label="Candidates">
				{#each [...visible, ...objects.filter((o) => o.t_s !== block.t_s)] as obj (obj)}
					<button
						class="flex w-full items-center justify-between gap-3 text-sm"
						aria-pressed={selected === obj}
						onclick={() => jump(obj)}
					>
						<span>
							<span style:color={categories[obj.kind].colour}>●</span>
							{obj.kind} · {obj.t_s.toFixed(1)} s
						</span>
						<span>{obj.reference ? obj.distance_m?.toFixed(2) + ' m' : obj.views + ' sweeps'}</span>
					</button>
				{:else}
					<p>No matching candidates.</p>
				{/each}
			</div>
		</div>
	</div>
</section>

<style>
	button,
	select {
		padding: 0.4rem 0.65rem;
		border-radius: 0.4rem;
		border: 1px solid color-mix(in srgb, currentColor 22%, transparent);
	}
	button:hover,
	button[aria-pressed='true'] {
		background: color-mix(in srgb, currentColor 12%, transparent);
	}
	button:disabled {
		opacity: 0.4;
	}
</style>
