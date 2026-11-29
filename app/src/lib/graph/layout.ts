import type { EdgeDto, EdgeKindDto, KindDto, NodeDto } from '#lib/ipc/bindings';

export const NODE_WIDTH = 208;
export const NODE_HEIGHT = 82;
export const COLUMN_GAP = 72;
export const ROW_GAP = 20;
export const BAND_GAP = 36;
export const UNLINKED_GAP = 72;

export type Point = { x: number; y: number };
export type Positions = Record<string, Point>;

export type LayoutInput = {
	nodes: NodeDto[];
	edges: EdgeDto[];
	kinds: KindDto[];
	edgeKinds: EdgeKindDto[];
	/** Manual positions win in Free mode; Flow uses the computed cascade. */
	free: boolean;
	/** Tidy turns this off so it can write the cascade over old drags. */
	useManual?: boolean;
};

export type LayoutResult = {
	positions: Positions;
	width: number;
	height: number;
	unlinked: string[];
	/** The y at which the unlinked area begins. */
	unlinkedY: number;
	/** Hard-edge ancestors of the selected release, for the path highlight. */
	path: string[];
	direct: string[];
};

type Graph = {
	nodes: NodeDto[];
	hard: EdgeDto[];
	linked: Set<string>;
};

/**
 * The dependency cascade. Hard edges (solid kinds) decide the layout; soft edges are
 * drawn but never pull a node. x is the longest path from a source, y the longest path
 * to a sink, so every hard edge moves down and right.
 */
export function layoutGraph(input: LayoutInput, focusKey: string | null = null): LayoutResult {
	const graph = build(input);
	const unlinked = input.nodes.filter((node) => !graph.linked.has(node.key));
	const connected = input.nodes.filter((node) => graph.linked.has(node.key));

	const component = collapse(graph, connected);
	const { layers, ranks } = rankComponents(graph, component);

	const sinks = connected.filter(
		(node) => node.kindSlug === 'release' && ranks.get(node.key) === 0
	);
	const anchor = sinks.find((node) => node.key === focusKey) ?? sinks[0];
	if (anchor) layers.set(anchor.key, Math.max(...layers.values()));

	const kind = new Map(input.kinds.map((item) => [item.slug, item]));
	const status = new Map(
		input.kinds.map((item) => [
			item.slug,
			new Map(item.statuses.map((entry, index) => [entry.id, index]))
		])
	);
	const order = (left: NodeDto, right: NodeDto): number => {
		const kindLeft = kind.get(left.kindSlug)?.position ?? Number.MAX_SAFE_INTEGER;
		const kindRight = kind.get(right.kindSlug)?.position ?? Number.MAX_SAFE_INTEGER;
		if (kindLeft !== kindRight) return kindLeft - kindRight;
		const statusLeft = status.get(left.kindSlug)?.get(left.status) ?? Number.MAX_SAFE_INTEGER;
		const statusRight = status.get(right.kindSlug)?.get(right.status) ?? Number.MAX_SAFE_INTEGER;
		if (statusLeft !== statusRight) return statusLeft - statusRight;
		return left.title.localeCompare(right.title);
	};

	const maxRank = Math.max(0, ...connected.map((node) => ranks.get(node.key) ?? 0));
	const bands = new Map<number, NodeDto[]>();
	for (const node of connected) {
		const band = maxRank - (ranks.get(node.key) ?? 0);
		const row = bands.get(band) ?? [];
		row.push(node);
		bands.set(band, row);
	}

	const positions: Positions = {};
	let cursor = 0;
	for (const band of [...bands.keys()].sort((left, right) => left - right)) {
		const row = bands.get(band) ?? [];
		row.sort((left, right) => {
			const layerLeft = layers.get(left.key) ?? 0;
			const layerRight = layers.get(right.key) ?? 0;
			if (layerLeft !== layerRight) return layerLeft - layerRight;
			if (left.key === anchor?.key) return 1;
			if (right.key === anchor?.key) return -1;
			return order(left, right);
		});
		const rowsPerColumn = new Map<number, number>();
		for (const node of row) {
			const column = layers.get(node.key) ?? 0;
			const index = rowsPerColumn.get(column) ?? 0;
			rowsPerColumn.set(column, index + 1);
			positions[node.key] = {
				x: column * (NODE_WIDTH + COLUMN_GAP),
				y: cursor + index * (NODE_HEIGHT + ROW_GAP)
			};
		}
		cursor += Math.max(...rowsPerColumn.values()) * (NODE_HEIGHT + ROW_GAP) - ROW_GAP + BAND_GAP;
	}

	const width = Math.max(
		NODE_WIDTH,
		...Object.values(positions).map((point) => point.x + NODE_WIDTH)
	);
	const height = Math.max(0, cursor - BAND_GAP);
	const unlinkedY = height + UNLINKED_GAP;
	const manual = input.free && input.useManual !== false;
	if (manual) {
		for (const node of connected) {
			if (node.x == null || node.y == null) continue;
			positions[node.key] = { x: node.x, y: node.y };
		}
	}

	// An unlinked node finds the first free slot, so a stored position for another
	// unlinked node never hides it underneath.
	const placed = Object.values(positions);
	for (const node of unlinked) {
		if (!manual || node.x == null || node.y == null) continue;
		positions[node.key] = { x: node.x, y: node.y };
		placed.push({ x: node.x, y: node.y });
	}
	let slot = 0;
	for (const node of unlinked) {
		if (manual && node.x != null && node.y != null) continue;
		for (;;) {
			const candidate = {
				x: (slot % 4) * (NODE_WIDTH + COLUMN_GAP),
				y: unlinkedY + Math.floor(slot / 4) * (NODE_HEIGHT + ROW_GAP)
			};
			slot += 1;
			const clash = placed.some(
				(point) =>
					Math.abs(point.x - candidate.x) < NODE_WIDTH + COLUMN_GAP / 2 &&
					Math.abs(point.y - candidate.y) < NODE_HEIGHT + ROW_GAP / 2
			);
			if (clash) continue;
			positions[node.key] = candidate;
			placed.push(candidate);
			break;
		}
	}

	return {
		positions,
		width: Math.max(width, ...Object.values(positions).map((point) => point.x + NODE_WIDTH)),
		height: Math.max(height, ...Object.values(positions).map((point) => point.y + NODE_HEIGHT), 0),
		unlinked: unlinked.map((node) => node.key),
		unlinkedY,
		direct: focusKey
			? [
					...new Set(
						graph.hard.filter((edge) => edge.toKey === focusKey).map((edge) => edge.fromKey)
					)
				]
			: [],
		path: focusKey ? [...hardAncestors(graph, focusKey)] : []
	};
}

function build(input: LayoutInput): Graph {
	const kinds = new Map(input.edgeKinds.map((kind) => [kind.slug, kind.style]));
	const hard = input.edges
		.filter((edge) => kinds.get(edge.kindSlug) === 'solid')
		.map((edge) =>
			edge.kindSlug === 'depends-on' ? { ...edge, fromKey: edge.toKey, toKey: edge.fromKey } : edge
		);
	return {
		nodes: input.nodes,
		hard,
		linked: new Set(input.edges.flatMap((edge) => [edge.fromKey, edge.toKey]))
	};
}

/** Tarjan's strongly connected components, so a cycle becomes one place. */
function collapse(graph: Graph, nodes: NodeDto[]): Map<string, number> {
	const index = new Map<string, number>();
	const low = new Map<string, number>();
	const onStack = new Set<string>();
	const stack: string[] = [];
	const components = new Map<string, number>();
	let next = 0;
	let count = 0;
	const outgoing = new Map<string, string[]>();
	for (const node of nodes) outgoing.set(node.key, []);
	for (const edge of graph.hard) {
		if (!outgoing.has(edge.fromKey) || !outgoing.has(edge.toKey)) continue;
		outgoing.get(edge.fromKey)?.push(edge.toKey);
	}

	const visit = (key: string): void => {
		index.set(key, next);
		low.set(key, next);
		next += 1;
		stack.push(key);
		onStack.add(key);
		for (const target of outgoing.get(key) ?? []) {
			if (!index.has(target)) {
				visit(target);
				low.set(key, Math.min(low.get(key) ?? 0, low.get(target) ?? 0));
			} else if (onStack.has(target)) {
				low.set(key, Math.min(low.get(key) ?? 0, index.get(target) ?? 0));
			}
		}
		if (low.get(key) !== index.get(key)) return;
		while (stack.length > 0) {
			const member = stack.pop();
			if (member === undefined) break;
			onStack.delete(member);
			components.set(member, count);
			if (member === key) break;
		}
		count += 1;
	};

	for (const node of nodes) if (!index.has(node.key)) visit(node.key);
	return components;
}

function rankComponents(
	graph: Graph,
	component: Map<string, number>
): { layers: Map<string, number>; ranks: Map<string, number> } {
	const componentCount = Math.max(0, ...component.values()) + 1;
	const outgoing = new Map<number, Set<number>>();
	const incoming = new Map<number, Set<number>>();
	for (let index = 0; index < componentCount; index += 1) {
		outgoing.set(index, new Set());
		incoming.set(index, new Set());
	}
	for (const edge of graph.hard) {
		const from = component.get(edge.fromKey);
		const to = component.get(edge.toKey);
		if (from === undefined || to === undefined || from === to) continue;
		outgoing.get(from)?.add(to);
		incoming.get(to)?.add(from);
	}

	const depth = new Map<number, number>();
	const order: number[] = [];
	const remaining = new Map<number, number>();
	for (let index = 0; index < componentCount; index += 1) {
		remaining.set(index, incoming.get(index)?.size ?? 0);
		if ((remaining.get(index) ?? 0) === 0) order.push(index);
	}
	for (let position = 0; position < order.length; position += 1) {
		const current = order[position];
		if (current === undefined) continue;
		const base = depth.get(current) ?? 0;
		for (const target of outgoing.get(current) ?? []) {
			depth.set(target, Math.max(depth.get(target) ?? 0, base + 1));
			const left = (remaining.get(target) ?? 1) - 1;
			remaining.set(target, left);
			if (left === 0) order.push(target);
		}
	}

	const rank = new Map<number, number>();
	for (const current of [...order].reverse()) {
		const targets = [...(outgoing.get(current) ?? [])];
		rank.set(
			current,
			targets.length === 0 ? 0 : Math.max(...targets.map((target) => (rank.get(target) ?? 0) + 1))
		);
	}

	const layers = new Map<string, number>();
	const ranks = new Map<string, number>();
	for (const node of graph.nodes) {
		const group = component.get(node.key);
		if (group === undefined) continue;
		layers.set(node.key, depth.get(group) ?? 0);
		ranks.set(node.key, rank.get(group) ?? 0);
	}
	return { layers, ranks };
}

function hardAncestors(graph: Graph, key: string): Set<string> {
	const incoming = new Map<string, string[]>();
	for (const edge of graph.hard) {
		const list = incoming.get(edge.toKey) ?? [];
		list.push(edge.fromKey);
		incoming.set(edge.toKey, list);
	}
	const seen = new Set<string>();
	const queue = [key];
	while (queue.length > 0) {
		const current = queue.pop();
		if (current === undefined) continue;
		for (const source of incoming.get(current) ?? []) {
			if (seen.has(source)) continue;
			seen.add(source);
			queue.push(source);
		}
	}
	seen.delete(key);
	return seen;
}

/** Content bounds for Fit. */
export function bounds(positions: Positions): {
	x: number;
	y: number;
	width: number;
	height: number;
} {
	const points = Object.values(positions);
	if (points.length === 0) return { x: 0, y: 0, width: 0, height: 0 };
	const minX = Math.min(...points.map((point) => point.x));
	const minY = Math.min(...points.map((point) => point.y));
	const maxX = Math.max(...points.map((point) => point.x + NODE_WIDTH));
	const maxY = Math.max(...points.map((point) => point.y + NODE_HEIGHT));
	return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}
