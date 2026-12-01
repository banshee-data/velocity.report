import type { SiteFeature } from '#lib/gerardus/client.js';
import { laneApprovals } from '#lib/gerardus/laneApprovals.js';

function feature(
	id: string,
	layer: string,
	tags: Record<string, string> = {},
	kind = 'travel_lane'
): SiteFeature {
	return { id, layer, kind, tags, geometry: { type: 'LineString', coordinates: [] } };
}

it('uses Gerardus adoption and latest review without counting an adopted lane twice', () => {
	const rows = laneApprovals([
		feature('a', 'lane_proposals', { adopted_by: 'saved-a', width_m: '2.7', confidence: 'high' }),
		feature('saved-a', 'street_use', { width_m: '2.8', street: 'Lombard St', bound: 'W' }),
		feature('b', 'lane_proposals', { review: 'reopened' }),
		feature('c', 'lane_proposals', { review: 'rejected' }),
		feature('surface', 'street_use', {}, 'surface')
	]);

	expect(rows).toEqual([
		expect.objectContaining({ id: 'a', label: 'Lombard St W', status: 'done', width: '2.8' }),
		expect.objectContaining({ id: 'b', status: 'pending', detail: 'Reopened for review' }),
		expect.objectContaining({ id: 'c', status: 'rejected' })
	]);
});

it('lists saved lanes with no current proposal and resolves explicit proposal tags', () => {
	const rows = laneApprovals([
		{ ...feature('manual', 'street_use'), author: 'Reviewer' },
		feature('a', 'lane_proposals'),
		feature('saved-a', 'street_use', { proposal: 'a' })
	]);

	expect(rows).toEqual([
		expect.objectContaining({ id: 'a', status: 'done' }),
		expect.objectContaining({ id: 'manual', status: 'done', detail: 'Reviewer' })
	]);
});

it('counts a saved lane once when Gerardus matches several proposals to it', () => {
	const rows = laneApprovals([
		feature('overlap-first', 'lane_proposals', { adopted_by: 'saved-a', confidence: 'medium' }),
		feature('original', 'lane_proposals', { confidence: 'high' }),
		feature('overlap-last', 'lane_proposals', { adopted_by: 'saved-a' }),
		feature('saved-a', 'street_use', { proposal: 'original' })
	]);

	expect(rows).toEqual([
		expect.objectContaining({ id: 'original', status: 'done', grade: 'high' })
	]);
});

it('keeps new proposals pending without a review message', () => {
	const rows = laneApprovals([feature('new', 'lane_proposals')]);

	expect(rows).toEqual([expect.objectContaining({ id: 'new', status: 'pending', detail: '' })]);
});
