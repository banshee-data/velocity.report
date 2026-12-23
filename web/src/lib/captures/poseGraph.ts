import settings from '../../../../config/experiments/route-slam/anchor-fit.json';
import { toLocal } from '#lib/align/pose.js';
import type { Anchor } from './motion';

export interface Step {
	ms: number;
	x: number;
	y: number;
	yaw: number;
}
export type Control = { pick: Anchor; index: number };
export const radians = Math.PI / 180;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
export const distance = (a: Step, b: Step) => Math.hypot(b.x - a.x, b.y - a.y);

export function rotate(x: number, y: number, a: number) {
	const c = Math.cos(a),
		s = Math.sin(a);
	return { x: c * x - s * y, y: s * x + c * y };
}

// The two poses on an odometry edge are adjacent. With unknowns [x,y,yaw]
// per node, every non-zero in the symmetric Hessian is within four diagonals.
// Store just that band and solve L Lᵀ δ = b in linear time and space.
const width = 5;
function solve(a: Float64Array, b: Float64Array) {
	for (let i = 0; i < b.length; i++) {
		for (let j = Math.max(0, i - width + 1); j <= i; j++) {
			const at = i * width + i - j;
			let v = a[at];
			for (let k = Math.max(0, i - width + 1); k < j; k++)
				v -= a[i * width + i - k] * a[j * width + j - k];
			if (i === j) {
				if (!(v > 0))
					throw new Error('Weak anchor geometry. Check the position and heading controls.');
				a[at] = Math.sqrt(v);
			} else {
				a[at] = v / a[j * width];
				b[i] -= a[at] * b[j];
			}
		}
		b[i] /= a[i * width];
	}
	for (let i = b.length - 1; i >= 0; i--) {
		for (let j = i + 1; j < Math.min(i + width, b.length); j++) b[i] -= a[j * width + j - i] * b[j];
		b[i] /= a[i * width];
	}
	return b;
}

// Initialise a rigid, scale-preserving alignment about the first control.
// An explicit compass bearing fixes yaw. Otherwise estimate it from positions.
// Never use a withheld pick to choose even the initial pose.
function initialAngle(path: Step[], controls: Control[], origin: Anchor) {
	const bearing = controls.find((c) => c.pick.useHeading);
	if (bearing) return -bearing.pick.headingDeg * radians - path[bearing.index].yaw;
	const start = path[controls[0].index];
	let dot = 0,
		cross = 0,
		baseline = false;
	for (const { pick, index } of controls) {
		const { east, north } = toLocal(origin, pick.lat, pick.lon);
		const x = path[index].x - start.x,
			y = path[index].y - start.y;
		if (Math.min(Math.hypot(x, y), Math.hypot(east, north)) >= settings.min_baseline_m)
			baseline = true;
		dot += x * east + y * north;
		cross += x * north - y * east;
	}
	if (!baseline || Math.hypot(dot, cross) < 1e-6) return undefined;
	return Math.atan2(cross, dot);
}

export function optimise(path: Step[], marks: Control[]) {
	const controls = marks.filter((c) => !c.pick.checkOnly);
	if (!controls.length) return;
	const origin = controls[0].pick,
		start = path[controls[0].index];
	const angle = initialAngle(path, controls, origin);
	if (angle === undefined) return;
	const raw = path.map((p) => ({
		...p,
		...rotate(p.x - start.x, p.y - start.y, angle),
		yaw: p.yaw + angle
	}));
	const fitted = raw.map((p) => ({ ...p }));
	const n = 3 * path.length;
	const a = new Float64Array(width * n),
		b = new Float64Array(n);
	// Add one scalar residual to Jᵀ W J and −Jᵀ W r.
	function factor(i: number, jac: number[], error: number, weight: number) {
		for (let j = 0; j < jac.length; j++) {
			const w = weight * jac[j];
			b[i + j] -= w * error;
			for (let k = 0; k <= j; k++) a[(i + j) * width + j - k] += w * jac[k];
		}
	}
	for (let iter = 0; iter < settings.iterations; iter++) {
		a.fill(0);
		b.fill(0);
		for (let i = 0; i < path.length - 1; i++) {
			const p = fitted[i],
				q = fitted[i + 1];
			const d = rotate(raw[i + 1].x - raw[i].x, raw[i + 1].y - raw[i].y, p.yaw - raw[i].yaw);
			const travel = Math.max(settings.min_step_m, distance(raw[i], raw[i + 1]));
			const w = 1 / (travel * settings.translation_m_per_sqrt_m ** 2);
			factor(3 * i, [-1, 0, d.y, 1], q.x - p.x - d.x, w);
			factor(3 * i, [0, -1, -d.x, 0, 1], q.y - p.y - d.y, w);
			factor(
				3 * i + 2,
				[-1, 0, 0, 1],
				wrap(q.yaw - p.yaw - (raw[i + 1].yaw - raw[i].yaw)),
				1 / (travel * (settings.yaw_deg_per_sqrt_m * radians) ** 2)
			);
		}
		for (const { pick, index } of controls) {
			const target = toLocal(origin, pick.lat, pick.lon),
				p = fitted[index];
			factor(3 * index, [1], p.x - target.east, 1 / settings.position_m ** 2);
			factor(3 * index + 1, [1], p.y - target.north, 1 / settings.position_m ** 2);
			if (pick.useHeading)
				factor(
					3 * index + 2,
					[1],
					wrap(p.yaw + pick.headingDeg * radians),
					1 / (settings.bearing_deg * radians) ** 2
				);
		}
		const update = solve(a, b);
		let max = 0;
		for (const [i, p] of fitted.entries()) {
			p.x += update[i * 3];
			p.y += update[i * 3 + 1];
			p.yaw += update[i * 3 + 2];
			max = Math.max(
				max,
				Math.abs(update[i * 3]),
				Math.abs(update[i * 3 + 1]),
				Math.abs(update[i * 3 + 2])
			);
		}
		if (!Number.isFinite(max)) throw new Error('No finite solution for these anchors.');
		if (max < 1e-6) break;
	}
	return { origin, raw, fitted, bearingUsed: controls.some((c) => c.pick.useHeading) };
}
