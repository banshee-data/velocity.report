<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { SvelteMap } from 'svelte/reactivity';
	import { getLocatedClips } from '#lib/api.js';
	import type * as Leaflet from 'leaflet';
	import 'leaflet/dist/leaflet.css';
	import roads from '../../../../public_html/src/geo/sf-survey-arterials.geojson?raw';
	import coast from '../../../../public_html/src/geo/sf-coastline.geojson?raw';
	import CloudView from './CloudView.svelte';
	import { stamp, validPosition, type Anchor, type Cloud } from './motion';
	import { geographic, interpolate, type RouteLeg } from './routeFit';
	import type { Pose } from '#lib/align/pose.js';
	import type { CrossingReview } from './crossings';
	import { layers } from './outlines';

	let {
		ms,
		legs,
		baseline,
		roadFit,
		crossingsReview,
		points,
		selected,
		cloud,
		sensorHeight,
		pick,
		seek
	}: {
		ms: number;
		legs?: RouteLeg[];
		baseline?: RouteLeg[];
		roadFit: boolean;
		crossingsReview?: CrossingReview;
		points: Anchor[];
		selected?: Pose;
		cloud?: Cloud;
		sensorHeight?: number;
		pick: (lat: number, lon: number, label?: string) => void;
		seek: (ms: number) => void;
	} = $props();
	let host: HTMLDivElement;
	let map = $state.raw<Leaflet.Map>();
	let L = $state.raw<typeof Leaflet>();
	let online = $state(false),
		project = $state(true),
		revision = $state(0);
	let streetLayer: Leaflet.LayerGroup | undefined;
	let message = $state('');
	let locations = $state.raw<{ name: string; lat: number; lon: number }[]>([]);
	let intersections: Leaflet.LayerGroup | undefined;
	function toggleCrossings() {
		if (!map || !intersections) return;
		if (map.getZoom() >= 16) intersections.addTo(map);
		else intersections.remove();
	}
	type Crossing = { lat: number; lon: number; street_1: string; street_2: string };
	let crossings = $state.raw<Crossing[]>([]);
	let search = $state('');
	const results = $derived(
		search.trim()
			? crossings
					.filter((c) =>
						search
							.toUpperCase()
							.trim()
							.split(/\s+/)
							.every((q) => (c.street_1 + ' ' + c.street_2).toUpperCase().includes(q))
					)
					.slice(0, 6)
			: []
	);
	const node = (label: string) => {
		const el = document.createElement('span');
		el.textContent = label;
		return el;
	};
	onMount(() => {
		let disposed = false;
		let observer: ResizeObserver;
		void import('leaflet')
			.then((lib) => {
				if (disposed) return;
				L = lib;
				const m = L.map(host, {
					preferCanvas: true,
					maxZoom: 23,
					minZoom: 2,
					attributionControl: false
				}).setView([37.79, -122.425], 13);
				L.control
					.attribution({ prefix: false })
					.addTo(m)
					.addAttribution('City and County of San Francisco · PDDL');
				L.control.scale({ imperial: false }).addTo(m);
				const background = m.createPane('overview');
				background.style.zIndex = '150';
				background.style.pointerEvents = 'none';
				const footprintPane = m.createPane('footprints');
				footprintPane.style.zIndex = '300';
				footprintPane.style.pointerEvents = 'none';
				L.geoJSON(JSON.parse(coast), {
					pane: 'overview',
					interactive: false,
					style: { color: '#81bacb', weight: 1, fillColor: '#f1f3f6', fillOpacity: 1 }
				}).addTo(m);
				L.geoJSON(JSON.parse(roads), {
					pane: 'overview',
					interactive: false,
					style: { color: '#abbac7', weight: 2 }
				}).addTo(m);
				m.on('click', (e) => {
					const p = e.latlng.wrap();
					if (validPosition(p.lat, p.lng)) pick(p.lat, p.lng);
				});
				m.on('move resize zoom', () => revision++);
				m.on('zoomend', toggleCrossings);
				void getLocatedClips()
					.then((clips) => {
						if (disposed) return;
						locations = clips.flatMap((c) => {
							const y = c.location?.origin_lat,
								x = c.location?.origin_lon;
							if (y == null || x == null || !validPosition(y, x)) return [];
							const name = c.dataset_id || c.description || c.clip_id.slice(0, 8);
							lib
								.circleMarker([y, x], {
									color: '#a35d14',
									radius: 5,
									weight: 2,
									bubblingMouseEvents: false
								})
								.bindTooltip(node(name))
								.on('click', () => m.setView([y, x], 18))
								.addTo(m);
							return [{ name, lat: y, lon: x }];
						});
					})
					.catch(() => {
						/* The offline overview also works with no clip index. */
					});
				observer = new ResizeObserver(() => m.invalidateSize());
				observer.observe(host);
				map = m;
			})
			.catch(() => (message = 'Map unavailable. Coordinates can still be entered below.'));
		return () => {
			disposed = true;
			observer?.disconnect();
			map?.remove();
		};
	});
	$effect(() => {
		if (!map || !L || !online) return;
		const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
			maxNativeZoom: 19,
			maxZoom: 23,
			attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
		}).addTo(map);
		tiles.on(
			'tileerror',
			() => (message = 'Street tiles unavailable. Switch off online tiles for the offline map.')
		);
		return () => {
			tiles.remove();
		};
	});
	$effect(() => {
		if (!map || !L || !crossingsReview) return;
		const streets = L.polyline(crossingsReview.lines, {
			pane: 'overview',
			interactive: false,
			color: '#8d9eac',
			weight: 1.5
		}).addTo(map);
		const group = L.layerGroup().addTo(map);
		for (const p of crossingsReview.missed) {
			L.circleMarker([p.lat, p.lon], {
				color: '#677586',
				weight: 2,
				fillColor: 'white',
				fillOpacity: 1,
				radius: 4,
				bubblingMouseEvents: false
			})
				.bindTooltip(node(p.label + ' · Map only'))
				.addTo(group);
		}
		return () => {
			streets.remove();
			group.remove();
		};
	});
	$effect(() => {
		if (!map || !L) return;
		const group = L.layerGroup().addTo(map);
		const errors = new Map(
			legs?.flatMap((l) => l.residuals.map((r) => [r.pick.ms, r.metres] as const))
		);
		if (!legs)
			L.polyline(
				points.map((p) => [p.lat, p.lon]),
				{ color: '#164b94', weight: 3, dashArray: '6 7', interactive: false }
			).addTo(group);
		for (const leg of legs ?? []) {
			const fit = leg.fit;
			if (!fit) continue;
			const reference = baseline?.find((b) => b.number === leg.number)?.fit;
			const layers = [
				...(baseline && !reference
					? []
					: [
							{
								path: reference?.fitted ?? fit.raw,
								origin: reference?.origin ?? fit.origin,
								color: '#bb550c',
								dashArray: '7 6',
								label: reference ? (roadFit ? 'Outlines' : 'Crossings only') : 'Before fit'
							}
						]),
				{
					path: fit.fitted,
					origin: fit.origin,
					color: '#00796e',
					dashArray: undefined,
					label: roadFit ? 'Outlines + edges' : baseline ? 'With outlines' : 'Anchored'
				}
			];
			for (const layer of layers) {
				if (!before && layer.dashArray) continue;
				const path = layer.path.map((p) => {
					const v = geographic(layer.origin, p);
					return L!.latLng(v.lat, v.lon);
				});
				L.polyline(path, {
					color: layer.color,
					weight: layer.dashArray ? 3 : 4,
					dashArray: layer.dashArray,
					bubblingMouseEvents: false
				})
					.bindTooltip(node(layer.label + ' · leg ' + leg.number + ' · click to seek'))
					.on('click', (event) => {
						let best = Infinity,
							index = 0;
						for (const [j, q] of path.entries()) {
							const d = q.distanceTo(event.latlng);
							if (d < best) {
								best = d;
								index = j;
							}
						}
						seek(layer.path[index].ms);
					})
					.addTo(group);
			}
			for (const { pick: p, index } of leg.marks) {
				const v = geographic(fit.origin, fit.fitted[index]);
				L.polyline(
					[
						[v.lat, v.lon],
						[p.lat, p.lon]
					],
					{ color: '#be3653', weight: 2, interactive: false }
				).addTo(group);
			}
		}
		for (const [index, p] of points.entries()) {
			const residual = errors.get(p.ms);
			const description = [
				index + 1,
				stamp(p.ms),
				p.label || p.kind,
				p.checkOnly ? 'Check' : 'Control',
				residual === undefined ? '' : residual.toFixed(1) + ' m'
			]
				.filter(Boolean)
				.join(' · ');
			L.circleMarker([p.lat, p.lon], {
				radius: 7,
				color: 'white',
				fillColor: p.checkOnly
					? '#be3653'
					: crossingsReview && 'counts' in p
						? 'halfWidth' in p
							? '#9e5a07'
							: '#087c93'
						: crossingsReview && p.kind === 'position'
							? '#8144ad'
							: '#174d96',
				weight: 2,
				fillOpacity: 1,
				bubblingMouseEvents: false
			})
				.bindTooltip(node(description))
				.on('click', () => seek(p.ms))
				.addTo(group);
		}
		return () => {
			group.remove();
		};
	});
	export function focusCrossings(area: { lat: number; lon: number }[]) {
		if (!map || !L || !area.length) return;
		map.fitBounds(L.latLngBounds(area.map((p) => [p.lat, p.lon])), {
			padding: [45, 65],
			maxZoom: 18,
			animate: false
		});
	}
	let before = $state(true);
	let buildings = $state(true);
	let zoom = $state(0);
	$effect(() => {
		const m = map;
		if (!m) return;
		const update = () => {
			zoom = m.getZoom();
		};
		update();
		m.on('zoomend', update);
		return () => {
			m.off('zoomend', update);
		};
	});
	const drawBuildings = $derived(buildings && zoom >= 16);
	let boundaries = $state(true);
	const drawEdges = $derived(boundaries && zoom >= 16);
	$effect(() => {
		const edges = crossingsReview?.outlines?.edges;
		if (!map || !L || !edges || !drawEdges) return;
		const group = L.layerGroup().addTo(map);
		for (const key of layers) {
			if (!edges.lines[key].length) continue;
			L.polyline(edges.lines[key], {
				color: key === 'ISLANDS' ? '#9c6b12' : '#08829d',
				weight: 1.6,
				opacity: 0.85,
				dashArray: key === 'CURBS_ALT' ? '4 3' : undefined,
				interactive: false,
				pane: 'footprints'
			}).addTo(group);
		}
		return () => {
			group.remove();
		};
	});
	$effect(() => {
		if (!map || !L || !drawBuildings || !crossingsReview?.outlines?.buildings.length) return;
		const footprints = L.polyline(crossingsReview.outlines.buildings, {
			color: '#79598c',
			opacity: 0.72,
			weight: 1.3,
			interactive: false,
			pane: 'footprints'
		}).addTo(map);
		return () => {
			footprints.remove();
		};
	});
	const placed = $derived(legs?.filter((l) => l.fit) ?? []);
	$effect(() => {
		if (!map || !L || !crossingsReview) return;
		// A link to an exact crossing should open at street scale. Keep the
		// operator's zoom and position when switching the fit at that time.
		untrack(() => {
			const current = points.find((p) => p.ms === ms);
			if (points.length) focusCrossings(current ? [current] : points);
		});
	});
	$effect(() => {
		if (!map || !L || !crossingsReview) return;
		const p = points.find((p) => p.ms === ms);
		if (!p) return;
		const r = placed.flatMap((l) => l.residuals).find((r) => r.pick.ms === p.ms);
		const original = baseline
			?.flatMap((b) => b.residuals)
			.find((e) => e.pick.ms === ms && e.pick.checkOnly);
		const title =
			p.label +
			(r
				? ' · ' + (original ? original.metres.toFixed(2) + ' → ' : '') + r.metres.toFixed(2) + ' m'
				: '');
		const marker = L.tooltip({ permanent: true, direction: 'top', offset: [0, -10] })
			.setLatLng([p.lat, p.lon])
			.setContent(node(title))
			.addTo(map);
		map.panInside([p.lat, p.lon], { padding: [65, 60], animate: false });
		return () => {
			marker.remove();
		};
	});
	const live = $derived.by(() => {
		const fit = placed.find((l) => ms >= l.start && ms <= l.end)?.fit;
		return fit ? geographic(fit.origin, interpolate(fit.fitted, ms)) : undefined;
	});
	const projected = $derived(selected ?? live);
	$effect(() => {
		if (!map || !L || !live) return;
		const dot = L.circleMarker([live.lat, live.lon], {
			radius: 6,
			weight: 2,
			color: 'white',
			fillColor: '#dc274d',
			fillOpacity: 1,
			interactive: false
		}).addTo(map);
		return () => {
			dot.remove();
		};
	});
	$effect(() => {
		if (!map || !selected || !L) return;
		const center = L.latLng(selected.lat, selected.lon);
		if (!map.getBounds().pad(-0.1).contains(center) || map.getZoom() < 17)
			map.setView(center, Math.max(17, map.getZoom()), { animate: false });
		const pin = L.marker(center, {
			draggable: true,
			title: 'Drag sensor position',
			icon: L.divIcon({ className: 'route-pin', iconSize: [25, 25] })
		}).addTo(map);
		pin.on('dragend', () => {
			const p = pin.getLatLng().wrap();
			if (validPosition(p.lat, p.lng)) pick(p.lat, p.lng);
		});
		return () => {
			pin.remove();
		};
	});
	// Place the projected scan between the tiles and route. Leaflet translates
	// the whole pane when panning, so keep the canvas aligned to the viewport.
	function scanLayer(element: HTMLDivElement, m: Leaflet.Map) {
		const align = () => {
			const origin = m.containerPointToLayerPoint([0, 0]);
			const size = m.getSize();
			element.style.transform = `translate(${origin.x}px, ${origin.y}px)`;
			element.style.width = size.x + 'px';
			element.style.height = size.y + 'px';
		};
		m.getPane('mapPane')!.appendChild(element);
		align();
		m.on('move resize zoom', align);
		return {
			destroy() {
				m.off('move resize zoom', align);
				element.remove();
			}
		};
	}
	const projection = $derived.by(() => {
		void revision;
		if (!map || !projected || !project) return;
		const { x, y } = map.latLngToContainerPoint([projected.lat, projected.lon]);
		return {
			x,
			y,
			scale:
				map.options.crs!.scale(map.getZoom()) /
				(40075016.686 * Math.cos((projected.lat * Math.PI) / 180))
		};
	});
	async function streets(files: FileList | null) {
		if (!map || !L || !files?.length) return;
		const group = L.layerGroup();
		const nodes = new SvelteMap<string, Crossing>();
		const bounds = L.latLngBounds([]);
		message = 'Reading local streets…';
		try {
			for (const file of Array.from(files)) {
				const tile = JSON.parse(await file.text());
				if (!Array.isArray(tile.segments) || !Array.isArray(tile.cross_streets)) throw new Error();
				for (const road of tile.segments) {
					for (const line of road.lines) {
						const path = line.map(([lon, lat]: number[]) => {
							if (!validPosition(lat, lon)) throw new Error();
							bounds.extend([lat, lon]);
							return [lat, lon];
						});
						L.polyline(path, { color: '#798fa4', weight: 3 })
							.bindTooltip(node(String(road.streetname)))
							.addTo(group);
					}
				}
				for (const c of tile.cross_streets) {
					if (
						!validPosition(c.lat, c.lon) ||
						typeof c.street_1 !== 'string' ||
						typeof c.street_2 !== 'string'
					)
						throw new Error();
					nodes.set([c.lat, c.lon, ...[c.street_1, c.street_2].sort()].join(':'), c);
				}
			}
			if (!bounds.isValid()) throw new Error();
			const markers = L.layerGroup();
			for (const c of nodes.values()) {
				const label = c.street_1 + ' × ' + c.street_2;
				L.circleMarker([c.lat, c.lon], {
					radius: 4,
					color: '#016968',
					weight: 2,
					fillOpacity: 0.5,
					bubblingMouseEvents: false
				})
					.bindTooltip(node(label))
					.on('click', () => pick(c.lat, c.lon, label))
					.addTo(markers);
			}
			streetLayer?.remove();
			streetLayer = group.addTo(map);
			crossings = [...nodes.values()];
			intersections?.remove();
			intersections = markers;
			map.fitBounds(bounds, { maxZoom: 18, animate: false });
			toggleCrossings();
			message = '';
		} catch {
			message = 'Select Gerardus street JSON tiles with road lines and crossings.';
		}
	}
</script>

<div class="frame" id="motion-map">
	<div class="host" bind:this={host}></div>
	{#if map && projection && projected}
		<div class="scan" use:scanLayer={map}>
			<CloudView {cloud} {sensorHeight} overlay={projection} heading={projected.headingDeg} />
		</div>{/if}
	<div class="buttons">
		<button
			onclick={() => {
				if (!map || !L) return;
				const bounds = L.latLngBounds(points.map((p) => [p.lat, p.lon]));
				for (const leg of placed) {
					const fit = leg.fit!;
					for (const p of fit.fitted) {
						const v = geographic(fit.origin, p);
						bounds.extend([v.lat, v.lon]);
					}
				}
				if (bounds.isValid())
					map.fitBounds(bounds, {
						padding: [28, 28],
						maxZoom: 19
					});
				else map.setView([37.79, -122.425], 13);
			}}
		>
			Fit route
		</button>
		<label><input type="checkbox" bind:checked={project} /> Project scan</label>
	</div>
	{#if placed.length}<div class="guide trace">
			━ {roadFit ? 'Outlines + edges' : baseline ? 'With outlines' : 'Anchored'} · Click line to seek
		</div>{:else if !selected}<div class="guide">Click to place the sensor at this time</div>{/if}
</div>
<div class="sources">
	{#if placed.length}<label class="raw">
			<input type="checkbox" bind:checked={before} /> ┅ {roadFit
				? 'Outlines'
				: baseline
					? 'Crossings only'
					: 'Before fit'}
		</label>{/if}
	{#if crossingsReview?.outlines?.edges}
		<label>
			<input type="checkbox" bind:checked={boundaries} /> Kerbs & islands{zoom < 16
				? ' · Zoom in'
				: ''}
		</label>
	{/if}
	{#if crossingsReview?.outlines?.buildings.length}
		<label>
			<input type="checkbox" bind:checked={buildings} /> Building outlines{zoom < 16
				? ' · Zoom in'
				: ''}
		</label>
	{/if}
	{#if locations.length}
		<select
			aria-label="Pan to a located clip"
			onchange={(e) => {
				const loc = locations[+e.currentTarget.value];
				if (loc) map?.setView([loc.lat, loc.lon], 18);
				e.currentTarget.value = '';
			}}
		>
			<option value="">Pan to a located clip</option>
			{#each locations as loc, i (loc)}<option value={i}>{loc.name}</option>{/each}
		</select>
	{/if}
	<label class="file">
		Load local streets<input
			type="file"
			multiple
			accept=".json"
			onchange={(e) => {
				void streets(e.currentTarget.files);
			}}
		/>
	</label>
	<label>
		<input type="checkbox" bind:checked={online} /> Send map area to OpenStreetMap for tiles
	</label>
	{#if crossings.length}
		<input
			class="search"
			type="search"
			bind:value={search}
			placeholder="Find among {crossings.length} intersections"
			aria-label="Find intersection"
		/>
		{#each results as c (c)}
			<button
				onclick={() => {
					pick(c.lat, c.lon, c.street_1 + ' × ' + c.street_2);
					search = '';
				}}
			>
				{c.street_1} × {c.street_2}
			</button>
		{/each}
	{/if}
	{#if message}<span role="status">{message}</span>{/if}
</div>

<style>
	.raw {
		color: #a74b0f;
	}
	.guide.trace {
		color: #00796e;
	}
	.frame {
		height: var(--pane-height);
		position: relative;
		isolation: isolate;
	}
	.host {
		height: 100%;
		background: #d1e8f0;
	}
	.scan {
		position: absolute;
		left: 0;
		top: 0;
		z-index: 350;
		pointer-events: none;
	}
	.host :global(.route-pin) {
		border-radius: 100%;
		border: 3px solid #be3653;
		box-shadow: 0 0 0 2px white;
		background: #ffffff22;
	}
	.buttons,
	.guide {
		position: absolute;
		z-index: 450;
		display: flex;
		gap: 6px;
		align-items: center;
		right: 12px;
		top: 12px;
	}
	.buttons > *,
	.guide,
	.file,
	.sources button {
		border: 1px solid #c5d1de;
		color: #1a3a52;
		background: white;
		border-radius: 6px;
		padding: 5px 8px;
		cursor: pointer;
		font-weight: 550;
		font-size: 12px;
	}
	.guide {
		top: auto;
		bottom: 30px;
		pointer-events: none;
		left: 50%;
		right: auto;
		transform: translateX(-50%);
		white-space: nowrap;
		box-shadow: 0 2px 8px #18253022;
	}
	.sources {
		display: flex;
		gap: 8px;
		align-items: center;
		flex-wrap: wrap;
		padding: 9px 13px;
		font-size: 12px;
	}
	select {
		max-width: 100%;
		border: 1px solid #c5d1de;
		border-radius: 6px;
		padding: 5px;
	}
	.file {
		position: relative;
		overflow: hidden;
	}
	.file:focus-within {
		outline: 2px solid teal;
	}
	.file input {
		position: absolute;
		inset: 0;
		opacity: 0;
		width: 100%;
		cursor: pointer;
	}
	.search {
		flex: 1 1 100%;
		border: 1px solid #91a9bb;
		border-radius: 6px;
		padding: 6px;
	}
	input {
		vertical-align: middle;
		accent-color: #087574;
	}
</style>
