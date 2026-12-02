import type { SiteFeature } from './client.js';

export const laneApprovalStatuses = ['done', 'pending', 'rejected'] as const;
export type LaneApprovalStatus = (typeof laneApprovalStatuses)[number];

export const laneApprovalLabels: Record<LaneApprovalStatus, string> = {
	done: 'Done',
	pending: 'Needs human review',
	rejected: 'Rejected'
};

export interface LaneApproval {
	id: string;
	label: string;
	status: LaneApprovalStatus;
	width: string;
	grade: string;
	detail: string;
}

function laneLabel(feature: SiteFeature): string {
	return (
		feature.tags.name ||
		[feature.tags.street, feature.tags.bound].filter(Boolean).join(' ') ||
		'Travel lane'
	);
}

export function laneApprovals(features: SiteFeature[]): LaneApproval[] {
	const lanes = features.filter(
		(feature) => feature.layer === 'street_use' && feature.kind === 'travel_lane'
	);
	const proposals = features.filter(
		(feature) => feature.layer === 'lane_proposals' && feature.kind === 'travel_lane'
	);
	const laneByID = new Map(lanes.map((lane) => [lane.id, lane]));
	const laneByProposal = new Map(lanes.map((lane) => [lane.tags.proposal, lane]));
	const approved = new Map<string, LaneApproval>();
	const rows: LaneApproval[] = [];
	for (const proposal of proposals) {
		const adoptedID = proposal.tags.adopted_by;
		const lane = laneByID.get(adoptedID) ?? laneByProposal.get(proposal.id);
		const savedID = lane?.id ?? adoptedID;
		const status = savedID ? 'done' : proposal.tags.review === 'rejected' ? 'rejected' : 'pending';
		const detail =
			status === 'done'
				? lane?.author || 'Saved in Gerardus'
				: status === 'rejected'
					? proposal.tags.review_note || 'Rejected in Gerardus'
					: proposal.tags.review === 'reopened'
						? 'Reopened for review'
						: '';
		const row: LaneApproval = {
			id: proposal.id,
			label: laneLabel(lane ?? proposal),
			status,
			width: lane?.tags.width_m || proposal.tags.width_m || '',
			grade: proposal.tags.confidence || '',
			detail
		};
		if (!savedID) {
			rows.push(row);
		} else if (!approved.has(savedID) || lane?.tags.proposal === proposal.id) {
			approved.set(savedID, row);
		}
	}
	for (const lane of lanes) {
		if (approved.has(lane.id)) continue;
		rows.push({
			id: lane.id,
			label: laneLabel(lane),
			status: 'done',
			width: lane.tags.width_m || '',
			grade: '',
			detail: lane.author || 'Saved in Gerardus'
		});
	}
	return [...rows, ...approved.values()].sort(
		(a, b) => a.label.localeCompare(b.label) || a.id.localeCompare(b.id)
	);
}
