<script lang="ts">
	import 'leaflet/dist/leaflet.css';
	import { onMount } from 'svelte';
	import type { LatLngBounds, LayerGroup, Map as LeafletMap } from 'leaflet';
	import {
		PASSES,
		coverageColour,
		faceArea,
		mapProjector,
		runsOfSamples,
		sampleAt,
		type Coverage,
		type Pass,
		type Point2,
		type Track
	} from './route-debug.js';

	interface Props {
		tracks: Track[];
		origin?: Point2;
		coverage?: Coverage;
		band: number;
		time: number;
		period: number;
		activePass: Pass;
		hidden: Pass[];
		selectedFace: string;
		basemap: boolean;
		fitRequest: number;
		onFace: (building: string, face: number) => void;
		onSample: (pass: Pass, time: number) => void;
	}

	let {
		tracks,
		origin,
		coverage,
		band,
		time,
		period,
		activePass,
		hidden,
		selectedFace,
		basemap,
		fitRequest,
		onFace,
		onSample
	}: Props = $props();
	let element: HTMLDivElement;
	let leaflet = $state.raw<typeof import('leaflet')>();
	let map = $state.raw<LeafletMap>();
	let layers = $state.raw<LayerGroup>();
	let cursor = $state.raw<LayerGroup>();
	let bounds: LatLngBounds | undefined;
	let fitted = -1;
	let error = $state('');
	const project = $derived(mapProjector(origin));

	onMount(() => {
		let cancelled = false;
		let instance: LeafletMap | undefined;
		let resize: ResizeObserver | undefined;
		void import('leaflet')
			.then((L) => {
				if (cancelled) return;
				instance = L.map(element, {
					crs: origin ? L.CRS.EPSG3857 : L.CRS.Simple,
					minZoom: origin ? 2 : -10,
					maxZoom: origin ? 20 : 6,
					preferCanvas: true,
					attributionControl: Boolean(origin)
				}).setView(origin ?? [0, 0], origin ? 15 : 0);
				L.control.scale({ imperial: false }).addTo(instance);
				layers = L.layerGroup().addTo(instance);
				cursor = L.layerGroup().addTo(instance);
				map = instance;
				leaflet = L;
				resize = new ResizeObserver(() => instance?.invalidateSize({ pan: false }));
				resize.observe(element);
			})
			.catch(() => {
				error = 'The map could not start.';
			});
		return () => {
			cancelled = true;
			resize?.disconnect();
			instance?.remove();
		};
	});

	$effect(() => {
		if (!map || !leaflet || !origin || !basemap) return;
		const tiles = leaflet
			.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
				attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
				maxNativeZoom: 19
			})
			.addTo(map);
		return () => {
			tiles.remove();
		};
	});

	$effect(() => {
		const m = map,
			L = leaflet,
			group = layers;
		if (!m || !L || !group) return;
		group.clearLayers();
		bounds = L.latLngBounds([]);
		for (const [id, building] of Object.entries(coverage?.buildings ?? {})) {
			for (const [index, face] of building.faces.entries()) {
				const ends = [project(face.a_m), project(face.b_m)];
				bounds.extend(ends);
				const area = faceArea(face, band);
				const selected = selectedFace === `${id}/${index}`;
				const line = L.polyline(ends, {
					color: selected ? '#ffffff' : coverageColour(area?.supported_share),
					weight: selected ? 6 : 4,
					opacity: area?.eligible_m2 ? 0.9 : 0.38
				}).addTo(group);
				line.on('click', () => onFace(id, index));
			}
		}
		for (const track of tracks) {
			for (const sample of track.points) bounds.extend(project(sample.p_m));
			if (hidden.includes(track.id)) continue;
			const parts = runsOfSamples(track.points, period * 1.5);
			for (const part of parts) {
				const locations = part.map((s) => project(s.p_m));
				const style = {
					color: PASSES[track.id].colour,
					weight: 3,
					opacity: 0.92
				};
				if (part.length === 1) {
					L.circleMarker(locations[0], { ...style, radius: 2 })
						.addTo(group)
						.on('click', () => onSample(track.id, part[0].t_s));
					continue;
				}
				L.polyline(locations, {
					...style,
					dashArray: track.id === 'reverse' || track.id === 'pass1' ? '6 6' : undefined
				})
					.addTo(group)
					.on('click', (event) => {
						const click = m.latLngToLayerPoint(event.latlng);
						let closest = 0,
							distance = Infinity;
						for (const [i, location] of locations.entries()) {
							const d = click.distanceTo(m.latLngToLayerPoint(location));
							if (d < distance) {
								closest = i;
								distance = d;
							}
						}
						onSample(track.id, part[closest].t_s);
					});
			}
		}
		if (fitted !== fitRequest && bounds.isValid()) {
			m.fitBounds(bounds.pad(0.1), {
				animate: false,
				maxZoom: origin ? 19 : 4
			});
			fitted = fitRequest;
		}
	});

	$effect(() => {
		const L = leaflet,
			group = cursor;
		if (!L || !group) return;
		group.clearLayers();
		for (const track of tracks) {
			if (hidden.includes(track.id)) continue;
			const pose = sampleAt(track.points, time, period / 2 + 1e-6);
			if (!pose) continue;
			const active = track.id === activePass;
			L.circleMarker(project(pose.p_m), {
				radius: active ? 6 : 4,
				weight: active ? 2 : 1,
				color: active ? '#ffffff' : '#0f172a',
				fillColor: PASSES[track.id].colour,
				fillOpacity: 1,
				interactive: false
			}).addTo(group);
		}
		group.eachLayer((layer) => (layer as import('leaflet').CircleMarker).bringToFront());
	});
</script>

<div
	class="map"
	role="region"
	aria-label="SLAM route and wall coverage map"
	bind:this={element}
></div>
{#if error}<p class="status" role="alert">{error}</p>{/if}

<style>
	.map {
		min-height: min(54vh, 620px);
		height: 100%;
		isolation: isolate;
		background-color: #14232e;
		background-image:
			linear-gradient(#9db9ce13 1px, transparent 1px),
			linear-gradient(90deg, #9db9ce13 1px, transparent 1px);
		background-size: 32px 32px;
	}
	.status {
		padding: 0.75rem;
	}
</style>
