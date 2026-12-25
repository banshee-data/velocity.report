import { angledMount, detectGround, displayCloud, normal, validMount, type Mount } from './ground';
import { axes, camera, orbit, pan, zoomAt, type Camera } from './orbit';

const mount = { roll: -3.5, pitch: 4.75, height: 2.23 };
function surface(m: Mount) {
	const [a, b, c] = normal(m);
	const xyz: number[] = [];
	for (let x = -7; x <= 7; x += 0.25)
		for (let y = -7; y <= 7; y += 0.25) xyz.push(x, y, -(m.height + a * x + b * y) / c);
	return { packets: 3, returns: xyz.length / 3, xyz };
}
describe('Road level and height', () => {
	it('finds a tilted floor among low clutter and shifts only the preview to road height', () => {
		const scan = surface(mount);
		const end = scan.xyz.length;
		for (let i = 0; i < 500; i++) scan.xyz.push(i % 8, i % 4, -1);
		const original = [...scan.xyz];
		const result = detectGround(scan)!;
		expect(result.roll).toBeCloseTo(mount.roll, 1);
		expect(result.pitch).toBeCloseTo(mount.pitch, 1);
		expect(result.height).toBeCloseTo(mount.height, 2);
		expect(result.support).toBeGreaterThan(0.7);
		expect(result.rms).toBeLessThan(0.01);
		const preview = displayCloud(scan, normal(result), result.height);
		expect(
			Math.max(
				...preview.xyz
					.slice(0, end)
					.filter((_, i) => i % 3 === 2)
					.map(Math.abs)
			)
		).toBeLessThan(0.01);
		expect(scan.xyz).toEqual(original);
		expect(validMount(result)).toBe(true);
		expect(angledMount(undefined, result)).toBe(false);
	});
	it('locks extra tilt for a recorded or measured angled mount', () => {
		const angled = { ...mount, roll: 22 };
		const result = detectGround(surface(angled))!;
		expect(result.height).toBeCloseTo(mount.height, 3);
		expect(angledMount(undefined, result)).toBe(true);
		expect(angledMount(normal(angled), detectGround(surface(mount)))).toBe(true);
		for (const v of [
			null,
			{},
			angled,
			{ ...mount, roll: 10, pitch: -10 },
			{ ...mount, height: 0.2 },
			{ ...mount, height: NaN },
			{ ...mount, pitch: 360 }
		])
			expect(validMount(v)).toBe(false);
	});
	it('does not infer a road from too few returns, a thin line or a distant floor', () => {
		const cloud = surface(mount);
		expect(detectGround({ ...cloud, xyz: [] })).toBeUndefined();
		expect(
			detectGround({ ...cloud, xyz: Array.from({ length: 500 }, (_, i) => [i % 8, 3, -2]).flat() })
		).toBeUndefined();
		expect(detectGround(surface({ ...mount, height: 5 }))).toBeUndefined();
	});
});
describe('Point cloud camera', () => {
	function projection(v: Camera) {
		const { c, s, cp, sp } = axes(v),
			x = 2 - v.x,
			y = 4 - v.y,
			z = 1 - v.z,
			k = 200 / v.radius;
		return [k * (c * x + s * y), -k * ((-x * s + y * c) * cp + z * sp)];
	}
	it('pans in screen coordinates and keeps the point beneath the cursor fixed', () => {
		const v = orbit(camera(), 167, 137);
		const [x, y] = projection(v);
		const [u, w] = projection(pan(v, -13, 42, 200 / v.radius));
		expect(u - x).toBeCloseTo(-13);
		expect(w - y).toBeCloseTo(42);
		for (const f of [0.1, 1.3, 25]) {
			const [p, q] = projection(zoomAt(v, f, x, y, 200 / v.radius));
			expect(p).toBeCloseTo(x);
			expect(q).toBeCloseTo(y);
		}
	});
	it('preserves the panned pivot and prevents inversion', () => {
		const v = pan(camera(), 20, 10, 5);
		expect(orbit(v, 20, 400)).toEqual({ ...v, yaw: 0.12, pitch: Math.PI / 2 });
		expect(orbit(v, 0, -1)).toEqual(v);
	});
});
