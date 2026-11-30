import type { EdgeDto, GraphDto, KindDto, NodeDto, StatusDto } from '#lib/ipc/bindings';

export type NodeDraft = {
	key: string;
	title: string;
	kind: string;
	status: string;
	body: string;
	x: number | null;
	y: number | null;
};

export type Filter = {
	search: string;
	kinds: Set<string>;
	statuses: Set<string>;
	attention: boolean;
};

export const ALL_TONES = ['neutral', 'active', 'warning', 'danger', 'done'] as const;

export function emptyFilter(): Filter {
	return { search: '', kinds: new Set(), statuses: new Set(), attention: false };
}

export function filterActive(filter: Filter): boolean {
	return (
		filter.search.trim() !== '' ||
		filter.kinds.size > 0 ||
		filter.statuses.size > 0 ||
		filter.attention
	);
}

export function matches(node: NodeDto, filter: Filter, graph: GraphDto): boolean {
	if (filter.kinds.size > 0 && !filter.kinds.has(node.kindSlug)) return false;
	if (filter.statuses.size > 0 && !filter.statuses.has(`${node.kindSlug}/${node.status}`))
		return false;
	if (filter.attention) {
		const tone = toneOf(graph, node);
		if (tone !== 'warning' && tone !== 'danger') return false;
	}
	const term = filter.search.trim().toLowerCase();
	if (!term) return true;
	return (
		node.title.toLowerCase().includes(term) ||
		node.key.toLowerCase().includes(term) ||
		node.body.toLowerCase().includes(term)
	);
}

export function kindOf(graph: GraphDto, slug: string): KindDto | undefined {
	return graph.kinds.find((kind) => kind.slug === slug);
}

export function statusOf(graph: GraphDto, node: NodeDto): StatusDto | undefined {
	return kindOf(graph, node.kindSlug)?.statuses.find((status) => status.id === node.status);
}

export function toneOf(graph: GraphDto, node: NodeDto): string {
	return statusOf(graph, node)?.tone ?? 'neutral';
}

export function statusLabel(graph: GraphDto, node: NodeDto): string {
	return statusOf(graph, node)?.label ?? node.status;
}

export function kindLabel(graph: GraphDto, slug: string): string {
	return kindOf(graph, slug)?.label ?? slug;
}

export function edgeKindOf(graph: GraphDto, slug: string) {
	return graph.edgeKinds.find((kind) => kind.slug === slug);
}

export function edgesForNode(
	graph: GraphDto,
	key: string
): { outgoing: EdgeDto[]; incoming: EdgeDto[] } {
	return {
		outgoing: graph.edges.filter((edge) => edge.fromKey === key),
		incoming: graph.edges.filter((edge) => edge.toKey === key)
	};
}

export function nodeByKey(graph: GraphDto, key: string): NodeDto | undefined {
	return graph.nodes.find((node) => node.key === key);
}

export function edgeCount(graph: GraphDto, key: string): number {
	return graph.edges.filter((edge) => edge.fromKey === key || edge.toKey === key).length;
}

export function draftFrom(node: NodeDto): NodeDraft {
	return {
		key: node.key,
		title: node.title,
		kind: node.kindSlug,
		status: node.status,
		body: node.body,
		x: node.x ?? null,
		y: node.y ?? null
	};
}

export function newDraft(graph: GraphDto, nodes: NodeDto[], title = ''): NodeDraft {
	const kind = graph.kinds[0];
	return {
		key: uniqueNodeKey(title || 'node', new Set(nodes.map((node) => node.key))),
		title,
		kind: kind?.slug ?? 'task',
		status: kind?.defaultStatus ?? 'todo',
		body: '',
		x: null,
		y: null
	};
}

export function signature(draft: NodeDraft | null): string {
	if (!draft) return '';
	return JSON.stringify([draft.kind, draft.status, draft.title, draft.body]);
}

/** Project and node keys share one shape: lower-case slug, starts with a letter. */
export function slugify(value: string, fallback = 'node'): string {
	let out = '';
	let hyphen = false;
	for (const character of value.toLowerCase()) {
		if (/[a-z0-9]/.test(character)) {
			if (hyphen && out) out += '-';
			hyphen = false;
			out += character;
		} else {
			hyphen = true;
		}
	}
	out = out.replace(/^-+|-+$/g, '').slice(0, 40);
	if (!out) return fallback;
	if (!/^[a-z]/.test(out)) out = `n-${out}`.slice(0, 40);
	return out;
}

export function uniqueNodeKey(title: string, existing: Set<string>): string {
	const base = slugify(title, 'node');
	if (!existing.has(base)) return base;
	for (let suffix = 2; suffix < 1000; suffix += 1) {
		const tail = `-${suffix}`;
		const candidate = `${base.slice(0, 40 - tail.length)}${tail}`;
		if (!existing.has(candidate)) return candidate;
	}
	return `${base.slice(0, 36)}-copy`;
}

export type SortKey = 'title' | 'kind' | 'status' | 'edges';

export function sortNodes(
	graph: GraphDto,
	nodes: NodeDto[],
	key: SortKey | null,
	direction: 'asc' | 'desc'
): NodeDto[] {
	const kindPosition = new Map(graph.kinds.map((kind) => [kind.slug, kind.position]));
	const statusPosition = new Map(
		graph.kinds.map((kind) => [
			kind.slug,
			new Map(kind.statuses.map((status, index) => [status.id, index]))
		])
	);
	const factor = direction === 'asc' ? 1 : -1;
	return [...nodes].sort((left, right) => {
		if (key === null) {
			const kind = (kindPosition.get(left.kindSlug) ?? 0) - (kindPosition.get(right.kindSlug) ?? 0);
			if (kind !== 0) return kind;
			return left.title.localeCompare(right.title);
		}
		let result = 0;
		if (key === 'title') result = left.title.localeCompare(right.title);
		else if (key === 'kind')
			result = kindLabel(graph, left.kindSlug).localeCompare(kindLabel(graph, right.kindSlug));
		else if (key === 'status') {
			const leftKind = statusPosition.get(left.kindSlug)?.get(left.status) ?? 0;
			const rightKind = statusPosition.get(right.kindSlug)?.get(right.status) ?? 0;
			result = leftKind - rightKind;
		} else {
			result = edgeCount(graph, left.key) - edgeCount(graph, right.key);
		}
		if (result === 0) result = left.title.localeCompare(right.title);
		return result * factor;
	});
}

export type StateTone =
	'done' | 'active' | 'warning' | 'danger' | 'proposed' | 'planned' | 'todo' | 'muted';

export function stateToneOf(graph: GraphDto, node: NodeDto): StateTone {
	const tone = toneOf(graph, node);
	if (tone === 'done') return 'done';
	if (tone === 'active') return 'active';
	if (tone === 'warning') return 'warning';
	if (tone === 'danger') return 'danger';
	const status = node.status.toLowerCase();
	if (status === 'proposed' || status === 'question') return 'proposed';
	if (status === 'planned') return 'planned';
	if (status === 'todo' || status === 'open') return 'todo';
	return 'muted';
}

export function stateDotTone(
	state: StateTone
): 'muted' | 'active' | 'success' | 'warning' | 'error' | 'proposed' | 'planned' | 'todo' {
	if (state === 'done') return 'success';
	if (state === 'danger') return 'error';
	return state;
}

export function toneDotClass(tone: string): 'muted' | 'info' | 'success' | 'warning' | 'error' {
	if (tone === 'warning') return 'warning';
	if (tone === 'danger') return 'error';
	if (tone === 'active') return 'info';
	if (tone === 'done') return 'success';
	return 'muted';
}
