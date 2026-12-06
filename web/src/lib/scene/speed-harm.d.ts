declare module '$scene/speed-harm.js' {
	interface SpeedHarmBand {
		key: string;
		css: string;
		fillCss: string;
	}

	export const MPS_TO_MPH: number;
	export function getSpeedHarmBand(speed: number, mphPerUnit?: number): SpeedHarmBand | null;
	export function speedHarmSegments(
		from: number,
		to: number
	): { start: number; end: number; band: SpeedHarmBand }[];
}
