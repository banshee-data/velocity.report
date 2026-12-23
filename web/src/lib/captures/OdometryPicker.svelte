<script lang="ts">
	import type { CaptureSession } from '#lib/types/captures.js';
	import { readOdometry, type Odometry } from './routeFit';

	let { session, value = $bindable() }: { session: CaptureSession; value?: Odometry } = $props();
	let loading = $state(false),
		error = $state('');
	let generation = 0;
	async function load(s: CaptureSession, file?: File) {
		const ticket = ++generation;
		loading = true;
		error = '';
		try {
			let raw: unknown;
			if (file) {
				if (file.size > 16 * 1024 ** 2)
					throw Error('Select a compact motion review JSON under 16 MiB.');
				raw = JSON.parse(await file.text());
			} else {
				const res = await fetch(
					'/api/lidar/capture/motion?' +
						new URLSearchParams({ session_id: s.session_id, odometry: '1' })
				);
				if (res.status === 204) return;
				if (!res.ok)
					throw Error('No usable server trajectory. Retry or load a motion review JSON.');
				raw = await res.json();
			}
			if (ticket === generation) value = readOdometry(raw, s);
		} catch (e) {
			if (ticket === generation) error = e instanceof Error ? e.message : 'Cannot open trajectory.';
		} finally {
			if (ticket === generation) loading = false;
		}
	}
	$effect(() => {
		const s = session;
		value = undefined;
		void load(s);
		return () => {
			generation++;
		};
	});
</script>

<div class="loader">
	{#if loading}<span>Opening odometry…</span>
	{:else if value}<strong>
			SLAM · {value.count.toLocaleString()} poses · {value.tracks.length} legs
		</strong>
	{:else}<span>Load odometry to fit the route to map picks.</span>{/if}
	<label>
		Load odometry<input
			type="file"
			accept=".json"
			onchange={(e) => {
				const file = e.currentTarget.files?.[0];
				if (file) void load(session, file);
				e.currentTarget.value = '';
			}}
		/>
	</label>
	{#if error}<span role="alert">{error}</span><button onclick={() => load(session)}>
			Retry
		</button>{/if}
</div>

<style>
	.loader {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 8px;
		font-size: 12px;
		color: #50627a;
		margin-bottom: 9px;
	}
	strong {
		color: #086467;
		font-weight: 600;
	}
	label,
	button {
		position: relative;
		overflow: hidden;
		cursor: pointer;
		border-radius: 5px;
		background: white;
		border: 1px solid #c5d3df;
		padding: 4px 8px;
		font-weight: 600;
	}
	label:focus-within {
		outline: 2px solid teal;
	}
	input {
		position: absolute;
		inset: 0;
		opacity: 0;
		cursor: pointer;
	}
	[role='alert'] {
		color: #972037;
	}
</style>
