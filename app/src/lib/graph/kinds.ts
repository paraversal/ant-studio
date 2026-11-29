import type { EdgeKindDto, KindDto, StatusDto } from '#lib/ipc/bindings';
import { slugify } from './model';

export type KindDraft = {
	original: string | null;
	slug: string;
	label: string;
	icon: string;
	statuses: StatusDto[];
	defaultStatus: string;
	position: number;
};

export type EdgeKindDraft = {
	original: string | null;
	slug: string;
	label: string;
	inverseLabel: string;
	style: string;
	position: number;
};

export const TONES = ['neutral', 'active', 'warning', 'danger', 'done'] as const;

export function draftOfKind(kind: KindDto): KindDraft {
	return {
		original: kind.slug,
		slug: kind.slug,
		label: kind.label,
		icon: kind.icon,
		statuses: kind.statuses.map((status) => ({ ...status })),
		defaultStatus: kind.defaultStatus,
		position: kind.position
	};
}

export function newKindDraft(position: number): KindDraft {
	return {
		original: null,
		slug: 'kind',
		label: '',
		icon: 'circle',
		statuses: [
			{ id: 'todo', label: 'Todo', tone: 'neutral' },
			{ id: 'doing', label: 'Doing', tone: 'active' },
			{ id: 'done', label: 'Done', tone: 'done' }
		],
		defaultStatus: 'todo',
		position
	};
}

export function draftOfEdgeKind(kind: EdgeKindDto): EdgeKindDraft {
	return {
		original: kind.slug,
		slug: kind.slug,
		label: kind.label,
		inverseLabel: kind.inverseLabel,
		style: kind.style,
		position: kind.position
	};
}

export function newEdgeKindDraft(position: number): EdgeKindDraft {
	return {
		original: null,
		slug: 'edge',
		label: '',
		inverseLabel: '',
		style: 'solid',
		position
	};
}

export function nextStatusId(statuses: StatusDto[]): string {
	const used = new Set(statuses.map((status) => status.id));
	let index = statuses.length + 1;
	while (used.has(`status-${index}`)) index += 1;
	return `status-${index}`;
}

export function kindDraftSlug(label: string): string {
	return slugify(label, 'kind');
}

export function edgeKindDraftSlug(label: string): string {
	return slugify(label, 'edge');
}
