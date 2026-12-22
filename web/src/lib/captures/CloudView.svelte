<script lang="ts">
	import type { Cloud } from './motion';
	let {
		cloud,
		overlay,
		heading = 0
	}: {
		cloud?: Cloud;
		overlay?: { x: number; y: number; scale: number };
		heading?: number;
	} = $props();
	let canvas: HTMLCanvasElement;
	let width = $state(0),
		height = $state(0);
	let yaw = $state(0),
		pitch = $state(0),
		radius = $state(38),
		dx = $state(0),
		dy = $state(0);
	let drag: { x: number; y: number; pan: boolean } | undefined;
	function reset(tilt: number) {
		yaw = 0;
		pitch = tilt;
		radius = 38;
		dx = 0;
		dy = 0;
	}
	function zoom(factor: number) {
		radius = Math.min(110, Math.max(4, radius * factor));
	}
	function move(e: PointerEvent) {
		if (!drag) return;
		const x = e.clientX - drag.x,
			y = e.clientY - drag.y;
		if (drag.pan) {
			dx += x;
			dy += y;
		} else {
			yaw += x * 0.009;
			pitch = Math.max(0, Math.min(Math.PI / 2, pitch - y * 0.009));
		}
		drag.x = e.clientX;
		drag.y = e.clientY;
	}
	$effect(() => {
		if (!width || !height) return;
		const ctx = canvas.getContext('2d');
		if (!ctx) return;
		const ratio = Math.min(2, window.devicePixelRatio || 1);
		canvas.width = width * ratio;
		canvas.height = height * ratio;
		ctx.scale(ratio, ratio);
		const cx = overlay?.x ?? width / 2 + dx,
			cy = overlay?.y ?? height / 2 + dy;
		const k = overlay?.scale ?? (Math.min(width, height) * 0.5) / radius;
		const theta = overlay ? (heading * Math.PI) / 180 : yaw;
		const c = Math.cos(theta),
			s = Math.sin(theta),
			cp = Math.cos(pitch),
			sp = Math.sin(pitch);
		if (!overlay) {
			ctx.lineWidth = 1;
			ctx.strokeStyle = '#253849';
			ctx.font = '11px monospace';
			ctx.fillStyle = '#90aabd';
			for (const r of [5, 10, 20, 40, 80]) {
				ctx.beginPath();
				ctx.ellipse(cx, cy, r * k, r * k * cp, 0, 0, Math.PI * 2);
				ctx.stroke();
				if (cp > 0.35) ctx.fillText(r + ' m', cx + 4, cy - r * k * cp - 3);
			}
		}
		const colors = overlay
			? ['#496492', '#007877', '#0957bc', '#b35109']
			: ['#507eaa', '#4cddce', '#c6f9ff', '#ffb86e'];
		const data = cloud?.xyz ?? [];
		// Group colours so each point only needs a projection and a pixel write.
		for (let band = 0; band < 4; band++) {
			ctx.fillStyle = colors[band];
			for (let i = 0; i < data.length; i += 3) {
				const z = data[i + 2];
				if ((z < -0.8 ? 0 : z < 1 ? 1 : z < 4 ? 2 : 3) !== band) continue;
				const u = cx + k * (data[i] * c + data[i + 1] * s);
				const v = cy - k * ((-data[i] * s + data[i + 1] * c) * cp + z * sp);
				if (u >= 0 && v >= 0 && u < width && v < height)
					ctx.fillRect(Math.round(u), Math.round(v), 1.25, 1.25);
			}
		}
		ctx.translate(cx, cy);
		ctx.rotate(theta);
		ctx.fillStyle = overlay ? '#982448' : '#fff';
		ctx.beginPath();
		ctx.moveTo(0, -10);
		ctx.lineTo(-6, 6);
		ctx.lineTo(0, 3);
		ctx.lineTo(6, 6);
		ctx.fill();
	});
</script>

<div class="viewer" class:overlay={!!overlay} bind:clientWidth={width} bind:clientHeight={height}>
	<canvas
		bind:this={canvas}
		aria-label={overlay ? 'Sensor projection' : 'Point cloud in metres relative to the sensor'}
		onpointerdown={(e) => {
			canvas.setPointerCapture(e.pointerId);
			drag = { x: e.clientX, y: e.clientY, pan: e.shiftKey || e.button === 1 };
		}}
		onpointermove={move}
		onlostpointercapture={() => (drag = undefined)}
		onwheel={(e) => {
			e.preventDefault();
			zoom(Math.exp(e.deltaY * 0.002));
		}}
	></canvas>
	{#if !overlay}
		<div class="tools">
			<button onclick={() => reset(0)}>Top</button><button onclick={() => reset(0.99)}>Tilt</button>
			<button aria-label="Zoom in on cloud" onclick={() => zoom(0.75)}>+</button><button
				aria-label="Zoom out of cloud"
				onclick={() => zoom(1.33)}
			>
				−
			</button>
		</div>
		<div class="scale">Height <i></i> −1 to 4+ m</div>
		<div class="hint">Drag to orbit · Shift + drag to pan · Scroll to zoom</div>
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
	@media (max-width: 800px) {
		.scale {
			display: none;
		}
	}
</style>
