<script lang="ts">
	import { onMount } from 'svelte';
	import { validMount, type Ground, type Mount, tilt } from './ground';
	let {
		ground,
		saved = $bindable(),
		locked,
		up,
		storageKey,
		enabled = $bindable()
	}: {
		ground?: Ground;
		saved?: Mount;
		locked: boolean;
		up?: number[];
		storageKey: string;
		enabled: boolean;
	} = $props();
	let roll = $state<number>(),
		pitch = $state<number>(),
		height = $state<number>(),
		warning = $state('');
	let draft = $derived({ roll, pitch, height });
	function fill(m?: Mount) {
		roll = m ? +m.roll.toFixed(2) : 0;
		pitch = m ? +m.pitch.toFixed(2) : 0;
		height = m ? +m.height.toFixed(3) : undefined;
	}
	onMount(() => {
		try {
			const m = JSON.parse(localStorage.getItem(storageKey) ?? 'null');
			if (validMount(m)) {
				saved = m;
				fill(m);
			}
		} catch {
			warning = 'Could not restore this session’s offsets.';
		}
	});
	function save(m?: Mount) {
		saved = m;
		fill(m);
		enabled = true;
		warning = '';
		try {
			if (m) localStorage.setItem(storageKey, JSON.stringify(m));
			else localStorage.removeItem(storageKey);
		} catch {
			warning = 'This change applies only until the page reloads.';
		}
	}
</script>

<details>
	<summary>
		Road level &amp; height · {#if !enabled}sensor axes{:else if locked}angled · no extra tilt{:else if saved}offset
			applied{:else if up}recorded normal{:else}sensor axes{/if}
		{#if enabled && ((saved && !locked) || (up && ground))}
			· {((!locked && saved ? saved.height : ground?.height) ?? 0).toFixed(2)} m above road{/if}
	</summary>
	{#if ground}
		<p>
			Local plane · roll {ground.roll.toFixed(2)}° · pitch {ground.pitch.toFixed(2)}° · height {ground.height.toFixed(
				2
			)} m · {(100 * ground.support).toFixed(0)}% support · {(100 * ground.rms).toFixed(1)} cm RMS
		</p>
	{:else}
		<p>No reliable local road plane in this scan.</p>
	{/if}
	{#if locked}
		<p>
			Angled mount or steep ground. Additional tilt is disabled. {up
				? 'The existing ' + tilt(up).toFixed(1) + '° recording correction is available.'
				: 'Load the recording’s odometry for its original correction.'}
		</p>
	{:else}
		<div class="fields">
			<label>Roll °<input type="number" step="0.01" bind:value={roll} /></label>
			<label>Pitch °<input type="number" step="0.01" bind:value={pitch} /></label>
			<label>Height m<input type="number" step="0.001" bind:value={height} /></label>
		</div>
		<div class="fields">
			<button disabled={!ground} onclick={() => fill(ground)}>Use detected</button>
			<button
				class="apply"
				disabled={!validMount(draft)}
				onclick={() => {
					if (validMount(draft)) save(draft);
				}}
			>
				Apply to session
			</button>
			<button onclick={() => save()}>Reset</button>
		</div>
		{#if saved}<p>
				Saved here · roll {saved.roll.toFixed(2)}° · pitch {saved.pitch.toFixed(2)}° · height {saved.height.toFixed(
					2
				)} m
			</p>{/if}
		<p>
			Choose level ground. Slope affects the estimate. Apply up to 12° of tilt and 0.65–3.6 m of
			height. This replaces the preview correction in both panes and leaves the fitted route
			unchanged.
		</p>
	{/if}
	{#if warning}<p role="alert">{warning}</p>{/if}
</details>

<style>
	details {
		padding: 4px 14px 10px;
		color: #38556a;
		font-size: 12px;
	}
	summary {
		cursor: pointer;
		color: #075e69;
		font-weight: 650;
	}
	p {
		margin-top: 6px;
	}
	.fields {
		display: flex;
		gap: 6px;
		flex-wrap: wrap;
		margin-top: 8px;
		align-items: flex-end;
	}
	label {
		display: grid;
		gap: 3px;
	}
	input,
	button {
		border: 1px solid #bdcfdc;
		padding: 5px 7px;
		color: #153955;
		border-radius: 5px;
		background: white;
	}
	input {
		width: 88px;
	}
	button {
		cursor: pointer;
		font-weight: 600;
	}
	button:disabled {
		opacity: 0.55;
		cursor: default;
	}
	button.apply {
		background: #066f6c;
		color: white;
	}
</style>
