import { readAtlas, type Atlas } from '#lib/slam/city-coverage.js';
import { planPasses, surveyOptions, type Proposal, type Street } from '#lib/slam/pass-planner.js';

export type Assignment = { street: Street; source: string };
export type Goals = { reduction_cm?: number; coverage_pp?: number; localisation_pp?: number };
export type Survey = { passes: Proposal[]; include: boolean; goals: Goals };

// Only a replacement evaluation invalidates the displayed measurements before
// parsing. A cancelled picker or rejected plan must leave the current comparison alone.
export async function readComparisonFile(
	file: Pick<File, 'size' | 'text'>,
	clearEvaluations?: () => void
): Promise<unknown> {
	clearEvaluations?.();
	if (file.size > 32 * 1024 * 1024) throw new Error('Choose a JSON file up to 32 MiB.');
	return JSON.parse(await file.text());
}

export function sameTiles(a: Atlas['street_tiles'], b: unknown) {
	return (
		typeof b === 'object' &&
		b !== null &&
		!Array.isArray(b) &&
		Object.keys(a).length === Object.keys(b).length &&
		Object.entries(a).every(
			([k, v]) => Object.hasOwn(b, k) && (b as Record<string, unknown>)[k] === v
		)
	);
}

export function saveSurvey(atlas: Atlas, survey: Survey) {
	const { include, passes, goals } = survey;
	const { steps } = planPasses(atlas, passes, include);
	return {
		schema: 'velocity/pass-plan/v1',
		baseline_sha256: atlas.audit_sha256,
		street_tiles: atlas.street_tiles,
		include_conditional: include,
		goals,
		// Freeze the projected order, node identities and per-node forecasts.
		plan: steps.map(({ pass, targets }) => [
			pass.street,
			pass.extent,
			...targets.map((t) => [t.id, t.before, t.gain])
		])
	};
}

export function restoreSurvey(atlas: Atlas, data: unknown): Survey {
	const file = data as ReturnType<typeof saveSurvey>;
	if (
		file?.schema !== 'velocity/pass-plan/v1' ||
		file.baseline_sha256 !== atlas.audit_sha256 ||
		!sameTiles(atlas.street_tiles, file.street_tiles) ||
		typeof file.include_conditional !== 'boolean' ||
		!Array.isArray(file.plan) ||
		!file.plan.length
	)
		throw new Error('Open the saved plan for this baseline audit and street cache.');
	const goals = file.goals;
	if (
		!goals ||
		typeof goals !== 'object' ||
		Array.isArray(goals) ||
		Object.entries(goals).some(
			([k, v]) =>
				!['reduction_cm', 'coverage_pp', 'localisation_pp'].includes(k) ||
				!Number.isFinite(v) ||
				v < 0 ||
				(k !== 'reduction_cm' && v > 100)
		)
	)
		throw new Error('Invalid improvement targets in the saved plan.');
	const passes = surveyOptions(atlas).flatMap(({ street, choices }) => {
		const row = file.plan.find((r) => Array.isArray(r) && r[0] === street);
		const pass = choices.find((c) => c.extent === row?.[1])?.pass;
		return pass ? [pass] : [];
	});
	const survey = { passes, include: file.include_conditional, goals };
	if (JSON.stringify(saveSurvey(atlas, survey).plan) !== JSON.stringify(file.plan))
		throw new Error('The saved crossings or projected gains differ. Check the planner version.');
	return survey;
}

export function sources(atlas: Atlas) {
	return [...new Set(atlas.visits.map((v) => v.source))];
}

// A later audit may contain only the new drives, or include previous sources.
// Never treat a reprocessed baseline source as a second observation.
export function readFollowUp(atlas: Atlas, data: unknown) {
	const later = readAtlas(data);
	const old = new Set(sources(atlas));
	const fresh = sources(later).filter((s) => !old.has(s));
	if ([...old, ...fresh].some((s) => s.trim() !== s))
		throw new Error('Remove leading and trailing spaces from source IDs in the audits.');
	if (atlas.audit_sha256 === later.audit_sha256 || !fresh.length)
		throw new Error('No new source. Use a later audit or replay an existing source.');
	if (
		!sameTiles(atlas.street_tiles, later.street_tiles) ||
		Object.entries(atlas.nodes).some(([id, n]) => {
			const other = later.nodes[id];
			return !other || n.name !== other.name || n.at[0] !== other.at[0] || n.at[1] !== other.at[1];
		})
	)
		throw new Error(
			'The street cache or crossing identities changed. Export both audits against the same streets.'
		);
	return { later, fresh };
}

export function comparePasses(
	atlas: Atlas,
	survey: Survey,
	later: Atlas | undefined,
	assigned: Assignment[],
	replay = ''
) {
	const { passes, include } = survey;
	const baseline = replay
		? { ...atlas, visits: atlas.visits.filter((v) => v.source !== replay) }
		: atlas;
	const plan = planPasses(baseline, passes, include);
	const observed = replay ? atlas : later;
	const used = new Set(sources(baseline));
	const byStreet = new Map<Street, ReturnType<typeof observe>>();
	const history = { ...baseline, visits: [...baseline.visits] };

	function observe({ street, source }: Assignment, index: number) {
		const pass = passes.find((p) => p.street === street);
		const rows = observed?.visits.filter((v) => v.source === source);
		if (!pass || !rows?.length || used.has(source) || byStreet.has(street))
			throw new Error('Match each new source to one planned pass only.');
		used.add(source);
		const inside = rows.filter((v) => pass.ids.includes(v.node));
		const visits = inside.filter((v) => include || !v.conditional);
		const hit = new Set(visits.map((v) => v.node));
		// Only observed, in-scope crossings from preceding captures can contribute
		// to this step. The projection stays in the original suggested order.
		const actual = planPasses(
			history,
			[{ ...pass, ids: pass.ids.filter((id) => hit.has(id)) }],
			include
		).steps[0];
		history.visits.push(...visits);
		return {
			source,
			order: index + 1,
			actual,
			hit,
			outside: rows.length - inside.length,
			excluded: inside.length - visits.length,
			walls: new Set(visits.filter((v) => v.walls).map((v) => v.node)).size,
			kerbs: new Set(visits.filter((v) => v.kerb).map((v) => v.node)).size
		};
	}
	assigned.forEach((link, i) => byStreet.set(link.street, observe(link, i)));
	const steps = plan.steps.map((step) => ({ ...step, observed: byStreet.get(step.pass.street) }));
	const after = planPasses(history, [], include).baseline;
	return { plan, steps, after };
}
