import { levelPreview } from './routeFit';
import type { Cloud } from './motion';

export interface Mount {
	roll: number;
	pitch: number;
	height: number;
}
export interface Ground extends Mount {
	support: number;
	rms: number;
}
const rad = Math.PI / 180;
export const maxTilt = 12;
export const tilt = (n: number[]) => Math.atan2(Math.hypot(n[0], n[1]), n[2]) / rad;
export function normal(m: Mount) {
	const x = m.roll * rad,
		y = m.pitch * rad;
	return [-Math.sin(y), Math.sin(x) * Math.cos(y), Math.cos(x) * Math.cos(y)];
}
export function validMount(value: unknown): value is Mount {
	const m = value as Mount;
	return (
		!!m &&
		[m.roll, m.pitch, m.height].every(Number.isFinite) &&
		Math.abs(m.roll) <= maxTilt &&
		Math.abs(m.pitch) <= maxTilt &&
		tilt(normal(m)) <= maxTilt &&
		m.height >= 0.65 &&
		m.height <= 3.6
	);
}

// Estimate z = ax + by + d in the original sensor frame. A deterministic
// subset bounds the work on a dense stop without privileging the first azimuths.
export function detectGround(cloud: Cloud): Ground | undefined {
	const v = cloud.xyz,
		samples: number[] = [];
	for (let i = 0; i < v.length; i += 3) {
		const r = v[i] ** 2 + v[i + 1] ** 2 + v[i + 2] ** 2;
		if (r >= 2.5 ** 2 && r <= 12 ** 2 && v[i + 2] < -0.5) samples.push(i);
	}
	if (samples.length < 160) return;
	const ids = Array.from(
		{ length: Math.min(samples.length, 3000) },
		(_, j) => samples[Math.floor(j * Math.max(1, samples.length / 3000))]
	);
	let seed = 4921;
	const pick = () => {
		seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
		return ids[Math.floor((seed / 4294967296) * ids.length)];
	};
	let best = 0,
		a = 0,
		b = 0,
		d = 0;
	for (let n = 0; n < 256; n++) {
		const i = pick(),
			j = pick(),
			k = pick();
		const dx = v[j] - v[i],
			dy = v[j + 1] - v[i + 1],
			dz = v[j + 2] - v[i + 2];
		const u = v[k] - v[i],
			w = v[k + 1] - v[i + 1],
			z = v[k + 2] - v[i + 2];
		const det = dx * w - dy * u;
		if (Math.abs(det) < 1) continue;
		const x = (dz * w - dy * z) / det,
			y = (dx * z - dz * u) / det,
			h = v[i + 2] - x * v[i] - y * v[i + 1];
		const length = Math.hypot(x, y, 1);
		if (length > 1.31 || -h / length < 0.65 || -h / length > 3.6) continue;
		let count = 0;
		for (const t of ids)
			if (Math.abs(v[t + 2] - x * v[t] - y * v[t + 1] - h) < 0.085 * length) count++;
		if (count > best) {
			a = x;
			b = y;
			d = h;
			best = count;
		}
	}
	if (!best) return;
	const residual = (i: number) => v[i + 2] - a * v[i] - b * v[i + 1] - d;
	for (const tol of [0.11, 0.075, 0.055]) {
		const width = tol * Math.hypot(a, b, 1);
		let x = 0,
			y = 0,
			z = 0,
			xx = 0,
			yy = 0,
			xy = 0,
			xz = 0,
			yz = 0,
			n = 0;
		for (const i of ids) {
			if (Math.abs(residual(i)) > width) continue;
			const u = v[i],
				w = v[i + 1],
				s = v[i + 2];
			n++;
			x += u;
			y += w;
			z += s;
			xx += u * u;
			yy += w * w;
			xy += u * w;
			xz += u * s;
			yz += w * s;
		}
		if (n < 100 || n < 0.16 * ids.length) return;
		xx -= (x * x) / n;
		yy -= (y * y) / n;
		xy -= (x * y) / n;
		xz -= (x * z) / n;
		yz -= (y * z) / n;
		const det = xx * yy - xy * xy;
		// Require spread in both directions, rejecting kerbs and thin strips.
		if (det <= 0.4 * n * (xx + yy)) return;
		a = (xz * yy - yz * xy) / det;
		b = (yz * xx - xz * xy) / det;
		d = (z - a * x - b * y) / n;
	}
	const length = Math.hypot(a, b, 1),
		height = -d / length;
	if (length > 1.31 || height < 0.65 || height > 3.6) return;
	let n = 0,
		sq = 0;
	for (const i of ids) {
		const r = residual(i) / length;
		if (Math.abs(r) <= 0.055) {
			sq += r * r;
			n++;
		}
	}
	if (n < 100 || n < 0.16 * ids.length) return;
	return {
		roll: Math.atan2(-b, 1) / rad,
		pitch: Math.asin(a / length) / rad,
		height,
		support: n / ids.length,
		rms: Math.sqrt(sq / n)
	};
}

export function displayCloud(scan: Cloud, up: number[], height: number): Cloud {
	const adjusted = levelPreview(scan, up);
	for (let i = 2; i < adjusted.xyz.length; i += 3) adjusted.xyz[i] += height;
	return adjusted;
}

export function angledMount(up?: number[], ground?: Ground) {
	return !!((up && tilt(up) > maxTilt) || (ground && tilt(normal(ground)) > maxTilt));
}
