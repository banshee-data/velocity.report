// Orthographic camera. Rotation always uses a fixed point in the cloud,
// including after a pan or a zoom away from the middle of the viewport.
export interface Camera {
	x: number;
	y: number;
	z: number;
	yaw: number;
	pitch: number;
	radius: number;
}
export const camera = (pitch = 0): Camera => ({ x: 0, y: 0, z: 0, yaw: 0, pitch, radius: 38 });
export function axes(view: Camera) {
	const c = Math.cos(view.yaw),
		s = Math.sin(view.yaw),
		cp = Math.cos(view.pitch),
		sp = Math.sin(view.pitch);
	return { c, s, cp, sp };
}
export function pan(view: Camera, dx: number, dy: number, scale: number): Camera {
	const { c, s, cp, sp } = axes(view);
	return {
		...view,
		x: view.x - (dx * c + dy * s * cp) / scale,
		y: view.y + (-dx * s + dy * c * cp) / scale,
		z: view.z + (dy * sp) / scale
	};
}
export function zoomAt(
	view: Camera,
	factor: number,
	dx: number,
	dy: number,
	scale: number
): Camera {
	const radius = Math.max(1.5, Math.min(150, view.radius * factor));
	const delta = radius / view.radius - 1;
	return { ...pan(view, dx * delta, dy * delta, scale), radius };
}
export function orbit(view: Camera, dx: number, dy: number): Camera {
	return {
		...view,
		yaw: view.yaw + dx * 0.006,
		pitch: Math.max(0, Math.min(Math.PI / 2, view.pitch + dy * 0.006))
	};
}
