<script lang="ts">
	import type { Cloud } from './motion';
	import { axes, camera, orbit, pan, zoomAt } from './orbit';
	import { SvelteMap } from 'svelte/reactivity';
	let {
		cloud,
		overlay,
		heading = 0,
		sensorHeight
	}: {
		cloud?: Cloud;
		overlay?: { x: number; y: number; scale: number };
		heading?: number;
		sensorHeight?: number;
	} = $props();
	let canvas: HTMLCanvasElement;
	let width = $state(0),
		height = $state(0);
	let view = $state.raw(camera());
	let panMode = $state(false);
	const scale = $derived((Math.min(width, height) * 0.5) / view.radius);
	const fingers = new SvelteMap<number, { x: number; y: number; pan: boolean }>();
	function reset(pitch: number) {
		view = camera(pitch);
		panMode = false;
	}
	function zoom(factor: number, x = 0, y = 0) {
		if (scale > 0) view = zoomAt(view, factor, x, y, scale);
	}
	function wheel(node: HTMLCanvasElement) {
		function scroll(e: WheelEvent) {
			if (overlay) return;
			e.preventDefault();
			const units = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? height : 1;
			zoom(
				Math.exp(Math.max(-0.45, Math.min(0.45, units * e.deltaY * 0.0016))),
				e.offsetX - width / 2,
				e.offsetY - height / 2
			);
		}
		node.addEventListener('wheel', scroll, { passive: false });
		return {
			destroy() {
				node.removeEventListener('wheel', scroll);
			}
		};
	}
	function move(e: PointerEvent) {
		const last = fingers.get(e.pointerId);
		if (!last || !scale) return;
		const dx = e.offsetX - last.x,
			dy = e.offsetY - last.y;
		const other = [...fingers.entries()].find(([id]) => id !== e.pointerId)?.[1];
		if (other) {
			const d = Math.hypot(last.x - other.x, last.y - other.y);
			const next = Math.hypot(e.offsetX - other.x, e.offsetY - other.y);
			view = pan(view, dx / 2, dy / 2, scale);
			if (d > 1 && next > 1)
				zoom(d / next, (e.offsetX + other.x - width) / 2, (e.offsetY + other.y - height) / 2);
		} else if (last.pan || e.shiftKey) view = pan(view, dx, dy, scale);
		else view = orbit(view, dx, dy);
		fingers.set(e.pointerId, { ...last, x: e.offsetX, y: e.offsetY });
	}
	let depth = new Float32Array(0),
		visible = new Uint8Array(0),
		pixels = new Uint32Array(0);
	$effect(() => {
		if (!width || !height) return;
		const ctx = canvas.getContext('2d');
		if (!ctx) return;
		const ratio = Math.min(2, window.devicePixelRatio || 1);
		const v = overlay ? { ...camera(), yaw: (heading * Math.PI) / 180 } : view;
		const { c, s, cp, sp } = axes(v);
		const k = overlay?.scale ?? scale;
		const cx = overlay?.x ?? width / 2 - k * (v.x * c + v.y * s);
		const cy = overlay?.y ?? height / 2 + k * ((-v.x * s + v.y * c) * cp + v.z * sp);
		const w = width,
			h = height,
			data = cloud?.xyz ?? [],
			map = !!overlay;
		const heightM = sensorHeight ?? 0,
			ground = sensorHeight !== undefined;
		const draw = requestAnimationFrame(() => {
			if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) {
				canvas.width = Math.round(w * ratio);
				canvas.height = Math.round(h * ratio);
			}
			ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
			ctx.clearRect(0, 0, w, h);
			if (!map) {
				ctx.lineWidth = 1;
				ctx.strokeStyle = '#253849';
				ctx.font = '11px monospace';
				ctx.fillStyle = '#90aabd';
				for (const r of [2, 5, 10, 20, 40, 80]) {
					ctx.beginPath();
					ctx.ellipse(cx, cy, r * k, r * k * cp, 0, 0, Math.PI * 2);
					ctx.stroke();
					if (cp > 0.35 && r * k > 26) ctx.fillText(r + ' m', cx + 4, cy - r * k * cp - 3);
				}
			}
			const colors = map
				? ['#496492', '#007877', '#0957bc', '#b35109']
				: ['#507eaa', '#4cddce', '#c6f9ff', '#ffb86e'];
			// Retain the nearest sample at each pixel. A high return behind a
			// kerb should never be painted on top just because of its colour.
			if (depth.length !== w * h) {
				depth = new Float32Array(w * h);
				visible = new Uint8Array(w * h);
			}
			if (pixels.length < data.length / 3) pixels = new Uint32Array(data.length / 3);
			let count = 0;
			depth.fill(-Infinity);
			for (let i = 0; i < data.length; i += 3) {
				const x = data[i],
					y = data[i + 1],
					z = data[i + 2],
					forward = -x * s + y * c;
				const u = Math.round(cx + k * (x * c + y * s)),
					row = Math.round(cy - k * (forward * cp + z * sp));
				if (u < 0 || row < 0 || u >= w || row >= h) continue;
				const index = row * w + u,
					range = z * cp - forward * sp;
				if (range <= depth[index]) continue;
				if (depth[index] === -Infinity) pixels[count++] = index;
				depth[index] = range;
				visible[index] = z < (ground ? 0.15 : -0.8) ? 0 : z < 1 ? 1 : z < 4 ? 2 : 3;
			}
			for (let band = 0; band < 4; band++) {
				ctx.fillStyle = colors[band];
				for (let i = 0; i < count; i++) {
					const j = pixels[i];
					if (visible[j] === band) ctx.fillRect(j % w, Math.floor(j / w), 1, 1);
				}
			}
			ctx.save();
			ctx.translate(cx, cy - k * heightM * sp);
			ctx.rotate(Math.atan2(s, c * cp));
			ctx.fillStyle = map ? '#982448' : '#fff';
			ctx.beginPath();
			ctx.moveTo(0, -10);
			ctx.lineTo(-6, 6);
			ctx.lineTo(0, 3);
			ctx.lineTo(6, 6);
			ctx.fill();
			ctx.restore();
		});
		return () => cancelAnimationFrame(draw);
	});
</script>

<div class="viewer" class:overlay={!!overlay} bind:clientWidth={width} bind:clientHeight={height}>
	<canvas
		bind:this={canvas}
		use:wheel
		aria-label={overlay ? 'Sensor projection' : 'Point cloud in metres relative to the sensor'}
		onpointerdown={(e) => {
			if (overlay || fingers.size >= 2) return;
			canvas.setPointerCapture(e.pointerId);
			fingers.set(e.pointerId, {
				x: e.offsetX,
				y: e.offsetY,
				pan: panMode || e.shiftKey || e.button !== 0
			});
		}}
		onpointermove={move}
		onlostpointercapture={(e) => fingers.delete(e.pointerId)}
		oncontextmenu={(e) => e.preventDefault()}
	></canvas>
	{#if !overlay}
		<div class="tools">
			<button onclick={() => reset(0)}>Top</button>
			<button onclick={() => reset(0.99)}>Tilt</button>
			<button aria-pressed={panMode} onclick={() => (panMode = !panMode)}>Pan</button>
			<button aria-label="Zoom in on cloud" onclick={() => zoom(0.75)}>+</button>
			<button aria-label="Zoom out of cloud" onclick={() => zoom(1.33)}>−</button>
		</div>
		<div class="scale">
			{sensorHeight === undefined ? 'Sensor Z' : 'Road height'} <i></i>
			{sensorHeight === undefined ? '−1' : '0'} to 4+ m
		</div>
		<div class="hint">
			{panMode ? 'Drag to pan' : 'Drag down to tilt · Shift + drag to pan'} · Scroll to zoom
		</div>
	{/if}
</div>

<style>
	.viewer,
	canvas {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
	}
	.viewer {
		background: #0c1a28;
		color: #b5c8d9;
		overflow: hidden;
		font-size: 11px;
	}
	canvas {
		cursor: grab;
		touch-action: none;
	}
	canvas:active {
		cursor: grabbing;
	}
	.overlay {
		background: none;
		pointer-events: none;
		z-index: 410;
	}
	.tools,
	.hint,
	.scale {
		position: absolute;
		display: flex;
		gap: 4px;
		align-items: center;
		left: 12px;
		top: 12px;
	}
	.tools button,
	.hint,
	.scale {
		background: #12293ee6;
		border: 1px solid #354958;
		border-radius: 6px;
		padding: 4px 8px;
	}
	.tools button {
		cursor: pointer;
		color: #e2f4ff;
		font-size: 13px;
	}
	.tools button[aria-pressed='true'] {
		background: #087875;
		border-color: #83e2de;
	}
	.tools button:hover {
		background: #22526a;
	}
	.hint,
	.scale {
		pointer-events: none;
	}
	.hint {
		top: auto;
		bottom: 12px;
	}
	.scale {
		left: auto;
		right: 12px;
	}
	i {
		display: block;
		width: 48px;
		height: 6px;
		border-radius: 2px;
		background: linear-gradient(90deg, #507eaa, #4cddce, #c6f9ff, #ffb86e);
	}
	@media (max-width: 1150px) {
		.scale {
			top: 54px;
		}
	}
</style>
