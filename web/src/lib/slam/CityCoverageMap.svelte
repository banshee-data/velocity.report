<script lang="ts">
	import 'leaflet/dist/leaflet.css';
	import { onMount } from 'svelte';
	import type { Map as StreetMap } from 'leaflet';
	import { evidence, sequences, type Atlas, type Stop, type Visit } from './city-coverage.js';

	let {
		atlas,
		stops,
		visits,
		selected,
		links,
		gaps,
		select
	}: {
		atlas: Atlas;
		stops: Stop[];
		visits: Visit[];
		selected: string;
		links: boolean;
		gaps: boolean;
		select: (id: string) => void;
	} = $props();

	const fills = ['#a1aec2', '#4fd5d1', '#ffbf55'];
	let element: HTMLDivElement;
	let L = $state.raw<typeof import('leaflet')>();
	let map = $state.raw<StreetMap>();
	let failed = $state(false);
	const unvisited = $derived.by(() => {
		const seen = new Set(atlas.visits.map((v) => v.node));
		return Object.entries(atlas.nodes).filter(([id]) => !seen.has(id));
	});

	function fit(city: boolean) {
		if (!map || !L) return;
		const points = city ? Object.values(atlas.nodes) : stops;
		if (points.length)
			map.fitBounds(L.latLngBounds(points.map((p) => p.at)), {
				padding: [42, 42],
				maxZoom: 16,
				animate: false
			});
	}
	function plainLabel(value: string) {
		const tag = document.createElement('span');
		tag.textContent = value;
		return tag;
	}

	onMount(() => {
		let cancelled = false;
		let observer: ResizeObserver | undefined;
		let instance: StreetMap | undefined;
		void import('leaflet')
			.then((lib) => {
				if (cancelled) return;
				instance = lib.map(element, {
					preferCanvas: true,
					minZoom: 10,
					maxZoom: 19,
					attributionControl: false,
					zoomSnap: 0.25
				});
				L = lib;
				map = instance;
				fit(!stops.length);
				lib.control.scale({ imperial: false }).addTo(instance);
				lib
					.polyline(atlas.lines, {
						color: '#55697e',
						weight: 1.3,
						opacity: 0.65,
						interactive: false
					})
					.addTo(instance);
				observer = new ResizeObserver(() => instance?.invalidateSize({ pan: false }));
				observer.observe(element);
			})
			.catch(() => (failed = true));
		return () => {
			cancelled = true;
			observer?.disconnect();
			instance?.remove();
		};
	});

	$effect(() => {
		const m = map,
			lib = L;
		if (!m || !lib || !gaps) return;
		const group = lib.layerGroup().addTo(m);
		function redraw() {
			if (!m || !lib) return;
			group.clearLayers();
			const bounds = m.getBounds().pad(0.1);
			for (const [id, n] of unvisited) {
				if (!bounds.contains(n.at)) continue;
				lib
					.circleMarker(n.at, {
						radius: m.getZoom() < 14 ? 1.4 : 3,
						weight: 0,
						fillColor: '#8da1b8',
						fillOpacity: 0.55
					})
					.bindTooltip(plainLabel(n.name + ' · No audit visit'))
					.on('click', () => select(id))
					.addTo(group);
			}
		}
		redraw();
		m.on('moveend', redraw);
		return () => {
			m.off('moveend', redraw);
			group.remove();
		};
	});

	$effect(() => {
		const m = map,
			lib = L;
		if (!m || !lib) return;
		const group = lib.layerGroup().addTo(m);
		if (links) {
			const segments = sequences(visits, atlas.nodes);
			if (segments.length)
				lib
					.polyline(segments, {
						color: '#c4e5ff',
						weight: 2,
						opacity: 0.65,
						dashArray: '5 5',
						interactive: false
					})
					.addTo(group);
		}
		for (const stop of stops) {
			const many = stop.visits.length > 1,
				conditional = stop.visits.some((v) => v.conditional);
			lib
				.circleMarker(stop.at, {
					radius: many ? 8 : 6,
					fillColor: fills[stop.rank],
					fillOpacity: 1,
					color: conditional ? '#d899ff' : '#101e2b',
					weight: conditional ? 2.5 : 1.5,
					dashArray: conditional ? '4 2' : undefined
				})
				.bindTooltip(
					plainLabel(
						stop.name +
							' · ' +
							evidence[stop.rank] +
							' · ' +
							stop.visits.length +
							(many ? ' visits' : ' visit')
					)
				)
				.on('click', () => select(stop.id))
				.addTo(group);
		}
		return () => {
			group.remove();
		};
	});

	$effect(() => {
		const m = map,
			lib = L,
			n = atlas.nodes[selected];
		if (!m || !lib || !n) return;
		if (!m.getBounds().pad(-0.1).contains(n.at)) m.panTo(n.at, { animate: false });
		const marker = lib
			.circleMarker(n.at, { radius: 12, color: '#fff', weight: 2, fill: false, interactive: false })
			.bindTooltip(plainLabel(n.name), { direction: 'top', offset: [0, -12], permanent: true })
			.addTo(m);
		return () => {
			marker.remove();
		};
	});
</script>

<div class="frame">
	<div
		bind:this={element}
		class="street-map"
		role="region"
		aria-label="Offline street and intersection map"
	></div>
	<div class="fit">
		<button onclick={() => fit(false)} disabled={!stops.length}>Fit visits</button>
		<button onclick={() => fit(true)}>Whole city</button>
	</div>
	<span class="credit">Streets © City and County of San Francisco</span>
	{#if failed}<p role="alert">
			Could not initialise the map. Visit details remain available below.
		</p>{/if}
</div>

<style>
	.frame {
		position: relative;
		isolation: isolate;
		background: #101e2b;
	}
	.street-map {
		height: clamp(26rem, 55vh, 45rem);
		background: #101e2b;
	}
	.fit,
	.credit {
		position: absolute;
		z-index: 500;
		right: 0.7rem;
	}
	.fit {
		top: 0.7rem;
		display: flex;
		gap: 0.25rem;
	}
	.fit button {
		background: #f1f6fa;
		color: #1c3547;
		cursor: pointer;
		border-radius: 0.35rem;
		font-size: 0.78rem;
		font-weight: 600;
		padding: 0.45rem 0.75rem;
	}
	.fit button:disabled {
		opacity: 0.6;
	}
	.credit {
		bottom: 0.45rem;
		background: #101e2bcf;
		color: #d7e8f9;
		padding: 0.15rem 0.4rem;
		font-size: 0.67rem;
	}
	.frame :global(.leaflet-tooltip) {
		color: #12263a;
		font-weight: 600;
		font-size: 11px;
	}
	.frame p {
		position: absolute;
		inset: 5rem 2rem auto;
		color: white;
	}
</style>
