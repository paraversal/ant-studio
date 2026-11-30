import type { EdgeDto, EdgeKindDto, KindDto, NodeDto } from '#lib/ipc/bindings';

export const NODE_WIDTH = 156;
export const NODE_HEIGHT = 64;
export const MIN_NODE_WIDTH = 104;
export const MAX_NODE_WIDTH = 166;
export const COLUMN_GAP = 32;
export const ROW_GAP = 10;
export const BAND_GAP = 24;
export const CASCADE_STEP = 20;
export const UNLINKED_GAP = 44;

export const PANE_PAD_X = 12;
export const PANE_TOP = 38;
export const PANE_PAD_BOTTOM = 12;
export const PANE_COL_GAP = 16;
export const PANE_ROW_GAP = 18;

const CARD_PAD_X = 26;
const CARD_CHROME_Y = 46;
const CARD_LINE_HEIGHT = 17;

export type Point = { x: number; y: number };
export type Size = { width: number; height: number };
export type Positions = Record<string, Point>;
export type PaneLayout = {
	key: string;
	x: number;
	y: number;
	width: number;
	height: number;
	children: string[];
};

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
	sizes: Record<string, Size>;
	panes: Record<string, PaneLayout>;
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

type MacroItem = {
	id: string;
	kindSlug: string;
	status: string;
	title: string;
	size: Size;
};

let measureCtx: CanvasRenderingContext2D | null | undefined;

function getMeasureContext(): CanvasRenderingContext2D | null {
	if (measureCtx !== undefined) return measureCtx;
	if (typeof document === 'undefined') {
		measureCtx = null;
		return null;
	}
	try {
		const canvas = document.createElement('canvas');
		const ctx = canvas.getContext('2d');
		if (ctx) {
			ctx.font = '600 14px "Atkinson Hyperlegible Next", system-ui, sans-serif';
		}
		measureCtx = ctx;
	} catch {
		measureCtx = null;
	}
	return measureCtx;
}

function charWidth(ch: string): number {
	if (ch === ' ') return 4.4;
	if (/[iljtfrI1|.,:;'"!`()[\]/\\]/.test(ch)) return 5.8;
	if (/[mwMW@QG%&?]/.test(ch)) return 11;
	if (/[A-Z0-9]/.test(ch)) return 8.8;
	return 7.9;
}

function measureTextWidth(text: string): number {
	const ctx = getMeasureContext();
	if (ctx) {
		return ctx.measureText(text).width * 1.04;
	}
	let width = 0;
	for (const ch of text) width += charWidth(ch);
	return width * 1.06;
}

function wrapTitle(title: string, maxLineWidth: number): { lines: number; widest: number } {
	const words = title.trim().split(/\s+/).filter(Boolean);
	if (words.length === 0) return { lines: 1, widest: 0 };
	const spaceW = measureTextWidth(' ');
	let lines = 1;
	let current = 0;
	let widest = 0;
	for (const word of words) {
		const wordW = measureTextWidth(word);
		if (current === 0) {
			if (wordW <= maxLineWidth) {
				current = wordW;
				widest = Math.max(widest, current);
			} else {
				// Long unbreakable token: wrap cleanly across character lines if needed.
				widest = Math.max(widest, Math.min(wordW, 186 - CARD_PAD_X));
				const extra = Math.ceil(wordW / Math.max(1, maxLineWidth));
				lines += Math.max(0, extra - 1);
				current = maxLineWidth;
			}
		} else if (current + spaceW + wordW <= maxLineWidth) {
			current += spaceW + wordW;
			widest = Math.max(widest, current);
		} else {
			lines += 1;
			current = wordW;
			widest = Math.max(widest, Math.min(wordW, 186 - CARD_PAD_X));
		}
	}
	return { lines, widest };
}

/** Deterministic card size for a node so layout and canvas agree without DOM measurement loops. */
export function nodeSize(node: Pick<NodeDto, 'title' | 'status'>, statusText?: string): Size {
	const label = statusText ?? node.status;
	const minForMeta = Math.max(MIN_NODE_WIDTH, Math.ceil(58 + label.length * 6.8));
	const title = node.title.trim();
	const singleW = measureTextWidth(title);
	if (singleW + CARD_PAD_X <= MAX_NODE_WIDTH) {
		const width = Math.max(minForMeta, Math.ceil(singleW) + CARD_PAD_X);
		return { width, height: CARD_CHROME_Y + CARD_LINE_HEIGHT };
	}
	const maxTextW = MAX_NODE_WIDTH - CARD_PAD_X;
	const wrapped = wrapTitle(title, maxTextW);
	const width = Math.min(186, Math.max(minForMeta, Math.ceil(wrapped.widest) + CARD_PAD_X));
	return {
		width,
		height: CARD_CHROME_Y + wrapped.lines * CARD_LINE_HEIGHT
	};
}

/**
 * The dependency cascade. Solid dependency edges drive the left-to-right flow; phases
 * connected via `contains` become encompassing panes whose children flow vertically/in lanes
 * inside the pane, while macro panes + standalone nodes use ALAP-tightened columns and a
 * downward gravity pass.
 */
export function layoutGraph(input: LayoutInput, focusKey: string | null = null): LayoutResult {
	const kindMap = new Map(input.kinds.map((item) => [item.slug, item]));
	const statusLabels = new Map<string, Map<string, string>>();
	const statusOrder = new Map<string, Map<string, number>>();
	for (const kind of input.kinds) {
		statusLabels.set(kind.slug, new Map(kind.statuses.map((entry) => [entry.id, entry.label])));
		statusOrder.set(kind.slug, new Map(kind.statuses.map((entry, idx) => [entry.id, idx])));
	}

	const sizes: Record<string, Size> = {};
	for (const node of input.nodes) {
		const label = statusLabels.get(node.kindSlug)?.get(node.status) ?? node.status;
		sizes[node.key] = nodeSize(node, label);
	}

	const nodeOrder = (
		left: { kindSlug: string; status: string; title: string },
		right: { kindSlug: string; status: string; title: string }
	): number => {
		const kindLeft = kindMap.get(left.kindSlug)?.position ?? Number.MAX_SAFE_INTEGER;
		const kindRight = kindMap.get(right.kindSlug)?.position ?? Number.MAX_SAFE_INTEGER;
		if (kindLeft !== kindRight) return kindLeft - kindRight;
		const statusLeft = statusOrder.get(left.kindSlug)?.get(left.status) ?? Number.MAX_SAFE_INTEGER;
		const statusRight =
			statusOrder.get(right.kindSlug)?.get(right.status) ?? Number.MAX_SAFE_INTEGER;
		if (statusLeft !== statusRight) return statusLeft - statusRight;
		return left.title.localeCompare(right.title);
	};

	const { phaseChildren, childToPhase } = extractPhaseGroups(input.nodes, input.edges);
	const graph = build(input, childToPhase);

	const unlinked = input.nodes.filter((node) => !graph.linked.has(node.key));
	const connected = input.nodes.filter((node) => graph.linked.has(node.key));
	const nodeByKey = new Map(input.nodes.map((node) => [node.key, node]));

	// Build internal layouts for every active Phase Pane (phases with >= 1 `contains` child).
	const internalLayouts = new Map<
		string,
		{ rel: Record<string, Point>; size: Size; children: string[] }
	>();
	for (const [phaseKey, children] of phaseChildren) {
		const phaseNode = nodeByKey.get(phaseKey);
		if (!phaseNode) continue;
		const statusText =
			statusLabels.get(phaseNode.kindSlug)?.get(phaseNode.status) ?? phaseNode.status;
		internalLayouts.set(
			phaseKey,
			layoutPhaseInternal(phaseNode, statusText, children, graph.hard, sizes, nodeOrder)
		);
	}

	// Construct macro items: 1 per Phase Pane + 1 per non-contained connected node.
	const macroOf = (key: string): string => childToPhase.get(key) ?? key;
	const macroItems: MacroItem[] = [];
	const macroSet = new Set<string>();
	for (const node of connected) {
		if (childToPhase.has(node.key)) continue;
		const internal = internalLayouts.get(node.key);
		macroSet.add(node.key);
		macroItems.push({
			id: node.key,
			kindSlug: node.kindSlug,
			status: node.status,
			title: node.title,
			size: internal
				? internal.size
				: (sizes[node.key] ?? { width: NODE_WIDTH, height: NODE_HEIGHT })
		});
	}

	// Deduplicate cross-macro hard edges.
	const macroHard: EdgeDto[] = [];
	const seenMacroEdges = new Set<string>();
	for (const edge of graph.hard) {
		const fromKey = macroOf(edge.fromKey);
		const toKey = macroOf(edge.toKey);
		if (fromKey === toKey || !macroSet.has(fromKey) || !macroSet.has(toKey)) continue;
		const sig = `${fromKey}\0${toKey}`;
		if (seenMacroEdges.has(sig)) continue;
		seenMacroEdges.add(sig);
		macroHard.push({ ...edge, fromKey, toKey });
	}
	const macroHardKeys = new Set(macroHard.flatMap((edge) => [edge.fromKey, edge.toKey]));
	const hardMacros = macroItems.filter((item) => macroHardKeys.has(item.id));
	const softMacros = macroItems.filter((item) => !macroHardKeys.has(item.id));
	const focusMacro = focusKey ? macroOf(focusKey) : null;

	// Partition hard macros into weakly connected components so independent tracks become clean bands.
	const hardBands = partitionWeakComponents(hardMacros, macroHard, focusMacro, nodeOrder);
	const bandOfHard = new Map<string, number>();
	const layers = new Map<string, number>();
	const component = new Map<string, number>();
	const bandData: Array<{
		items: MacroItem[];
		edges: EdgeDto[];
		layers: Map<string, number>;
		ranks: Map<string, number>;
		hardPreds: Map<string, string[]>;
		hardOuts: Map<string, string[]>;
		component: Map<string, number>;
		anchor: MacroItem | undefined;
		maxLayer: number;
	}> = [];

	for (let bandIdx = 0; bandIdx < hardBands.length; bandIdx += 1) {
		const bandItems = hardBands[bandIdx]!;
		const bandSet = new Set(bandItems.map((item) => item.id));
		for (const item of bandItems) bandOfHard.set(item.id, bandIdx);
		const bandEdges = macroHard.filter(
			(edge) => bandSet.has(edge.fromKey) && bandSet.has(edge.toKey)
		);
		const bandGraph: Graph = {
			nodes: bandItems.map((item) => ({
				id: 0,
				key: item.id,
				kindId: 0,
				kindSlug: item.kindSlug,
				title: item.title,
				body: '',
				status: item.status,
				x: null,
				y: null,
				updatedAt: 0
			})),
			hard: bandEdges,
			linked: bandSet
		};
		const bandComp = collapse(bandGraph, bandGraph.nodes);
		const {
			layers: bandLayers,
			ranks: bandRanks,
			hardPreds: bandPreds,
			hardOuts: bandOuts
		} = rankComponents(bandGraph, bandGraph.nodes, bandComp);
		const sinks = bandItems.filter(
			(item) => item.kindSlug === 'release' && bandRanks.get(item.id) === 0
		);
		const anchor = sinks.find((item) => item.id === focusMacro) ?? sinks[0];
		const maxLayer = Math.max(0, ...bandLayers.values());
		if (anchor) bandLayers.set(anchor.id, maxLayer);
		for (const [key, layer] of bandLayers) layers.set(key, layer);
		for (const [key, comp] of bandComp) component.set(key, comp);
		bandData.push({
			items: bandItems,
			edges: bandEdges,
			layers: bandLayers,
			ranks: bandRanks,
			hardPreds: bandPreds,
			hardOuts: bandOuts,
			component: bandComp,
			anchor,
			maxLayer
		});
	}

	// Soft-only macro items join their nearest hard macro neighbor's column and band.
	const mappedSoftEdges: EdgeDto[] = input.edges
		.filter(
			(edge) => !(edge.kindSlug === 'contains' && childToPhase.get(edge.toKey) === edge.fromKey)
		)
		.map((edge) => ({
			...edge,
			fromKey: macroOf(edge.fromKey),
			toKey: macroOf(edge.toKey)
		}))
		.filter((edge) => edge.fromKey !== edge.toKey);
	const softColumns = assignSoftColumns(mappedSoftEdges, macroHardKeys, layers);
	const softBand = assignSoftBands(mappedSoftEdges, macroHardKeys, bandOfHard);

	const maxHardLayer = Math.max(0, ...layers.values());
	const totalLayers = Math.max(maxHardLayer, ...softColumns.values(), 0);
	const macroSizeById = new Map(macroItems.map((item) => [item.id, item.size]));
	const columnWidths = new Array<number>(totalLayers + 1).fill(0);
	for (const item of hardMacros) {
		const col = layers.get(item.id) ?? 0;
		columnWidths[col] = Math.max(columnWidths[col] ?? 0, item.size.width);
	}
	for (const item of softMacros) {
		const col = softColumns.get(item.id) ?? 0;
		columnWidths[col] = Math.max(columnWidths[col] ?? 0, item.size.width);
	}
	const columnX = new Array<number>(totalLayers + 1).fill(0);
	let cursorX = 0;
	for (let col = 0; col <= totalLayers; col += 1) {
		columnX[col] = cursorX;
		if ((columnWidths[col] ?? 0) > 0) cursorX += (columnWidths[col] ?? 0) + COLUMN_GAP;
	}

	const macroPositions: Positions = {};
	let bandCursorY = 0;

	for (let bandIdx = 0; bandIdx < bandData.length; bandIdx += 1) {
		const band = bandData[bandIdx]!;
		const isFloatingRoot = (item: MacroItem): boolean => {
			if (internalLayouts.has(item.id) || item.id === band.anchor?.id) return false;
			const comp = band.component.get(item.id);
			const hasHardPred = (band.hardPreds.get(item.id) ?? []).some(
				(pred) => band.component.get(pred) !== comp
			);
			return !hasHardPred && (band.layers.get(item.id) ?? 0) > 0;
		};

		const bandPositions: Positions = {};
		const columnBuckets = new Map<number, string[]>();
		const floatingRootsByLayer = new Map<number, MacroItem[]>();

		// 1) Initial topological ordering + floating root split.
		for (let layer = 0; layer <= band.maxLayer; layer += 1) {
			const layerItems = band.items.filter((item) => (band.layers.get(item.id) ?? 0) === layer);
			const roots = layerItems.filter(isFloatingRoot);
			if (roots.length > 0) floatingRootsByLayer.set(layer, roots);
			const columnNodes = layerItems.filter((item) => !isFloatingRoot(item));
			columnNodes.sort((left, right) => {
				if (left.id === band.anchor?.id) return 1;
				if (right.id === band.anchor?.id) return -1;
				const rankLeft = band.ranks.get(left.id) ?? 0;
				const rankRight = band.ranks.get(right.id) ?? 0;
				if (rankLeft !== rankRight) return rankRight - rankLeft;
				return nodeOrder(left, right);
			});
			columnBuckets.set(
				layer,
				columnNodes.map((item) => item.id)
			);
		}

		// 2) Forward/backward barycenter sweeps to minimize edge crossings across layers.
		barycenterSweep(
			band.maxLayer,
			columnBuckets,
			band.hardPreds,
			band.hardOuts,
			band.component,
			band.anchor?.id
		);

		// 3) Cascade placement top-down using barycenter order.
		for (let layer = 0; layer <= band.maxLayer; layer += 1) {
			const bucket = columnBuckets.get(layer) ?? [];
			let nextY = 0;
			for (const id of bucket) {
				const size = macroSizeById.get(id) ?? { width: NODE_WIDTH, height: NODE_HEIGHT };
				const comp = band.component.get(id);
				let minFromPreds = 0;
				for (const pred of band.hardPreds.get(id) ?? []) {
					if (band.component.get(pred) === comp) continue;
					const predY = bandPositions[pred]?.y;
					if (predY !== undefined) minFromPreds = Math.max(minFromPreds, predY + CASCADE_STEP);
				}
				const y = Math.max(nextY, minFromPreds);
				bandPositions[id] = { x: columnX[layer] ?? 0, y };
				nextY = y + size.height + ROW_GAP;
			}
		}

		// 4) Pull source/intermediate pipeline items downward toward targets when column space allows.
		for (let layer = band.maxLayer - 1; layer >= 0; layer -= 1) {
			const bucket = columnBuckets.get(layer) ?? [];
			for (let index = bucket.length - 1; index >= 0; index -= 1) {
				const key = bucket[index];
				if (!key) continue;
				const itemSize = macroSizeById.get(key) ?? { width: NODE_WIDTH, height: NODE_HEIGHT };
				const comp = band.component.get(key);
				const outs = (band.hardOuts.get(key) ?? []).filter(
					(target) => band.component.get(target) !== comp
				);
				if (outs.length === 0) continue;
				let maxAllowed = Math.min(
					...outs.map((target) => (bandPositions[target]?.y ?? 0) - CASCADE_STEP)
				);
				const nextInColumn = bucket[index + 1];
				if (nextInColumn) {
					maxAllowed = Math.min(
						maxAllowed,
						(bandPositions[nextInColumn]?.y ?? 0) - itemSize.height - ROW_GAP
					);
				}
				const current = bandPositions[key];
				if (current && Number.isFinite(maxAllowed) && maxAllowed > current.y) {
					current.y = maxAllowed;
				}
			}
		}

		// 5) Place floating roots above their nearest target in free intervals of their column.
		for (let layer = band.maxLayer - 1; layer >= 0; layer -= 1) {
			const roots = floatingRootsByLayer.get(layer);
			if (!roots || roots.length === 0) continue;
			const bucket = columnBuckets.get(layer) ?? [];
			const colW = columnWidths[layer] ?? MAX_NODE_WIDTH;
			const colStartX = columnX[layer] ?? 0;
			const minTargetY = (key: string): number => {
				const comp = band.component.get(key);
				const outs = (band.hardOuts.get(key) ?? []).filter((t) => band.component.get(t) !== comp);
				if (outs.length === 0) return 0;
				return Math.min(...outs.map((t) => bandPositions[t]?.y ?? 0));
			};
			roots.sort((a, b) => minTargetY(b.id) - minTargetY(a.id) || nodeOrder(a, b));

			const occupiedBoxes: Array<{ start: number; end: number }> = bucket
				.map((id) => {
					const y = bandPositions[id]?.y ?? 0;
					const h = macroSizeById.get(id)?.height ?? NODE_HEIGHT;
					return { start: y, end: y + h };
				})
				.sort((a, b) => a.start - b.start);

			const shelves: MacroItem[][] = [];
			for (const root of roots) {
				const lastShelf = shelves[shelves.length - 1];
				if (lastShelf) {
					const usedW =
						lastShelf.reduce((sum, item) => sum + item.size.width, 0) +
						lastShelf.length * PANE_COL_GAP;
					if (usedW + root.size.width <= colW) {
						lastShelf.push(root);
						continue;
					}
				}
				shelves.push([root]);
			}

			for (const shelf of shelves) {
				const shelfHeight = Math.max(...shelf.map((item) => item.size.height));
				const limit = Math.min(...shelf.map((item) => minTargetY(item.id))) - CASCADE_STEP;
				let placedY = limit - shelfHeight;
				occupiedBoxes.sort((a, b) => a.start - b.start);
				for (let idx = occupiedBoxes.length - 1; idx >= 0; idx -= 1) {
					const box = occupiedBoxes[idx]!;
					if (placedY < box.end + ROW_GAP && placedY + shelfHeight + ROW_GAP > box.start) {
						placedY = box.start - shelfHeight - ROW_GAP;
					}
				}
				let xOffset = colStartX;
				for (const root of shelf) {
					bandPositions[root.id] = { x: xOffset, y: placedY };
					xOffset += root.size.width + PANE_COL_GAP;
					bucket.push(root.id);
				}
				occupiedBoxes.push({ start: placedY, end: placedY + shelfHeight });
			}
			columnBuckets.set(layer, bucket);
		}

		// 6) Place soft-only macro items attached to this band right next to their connected neighbor.
		const bandSoft = softMacros.filter((item) => softBand.get(item.id) === bandIdx).sort(nodeOrder);
		placeSoftNearNeighbors(
			bandSoft,
			mappedSoftEdges,
			softColumns,
			columnX,
			bandPositions,
			macroSizeById
		);

		// Normalize band y-coordinates to start cleanly at bandCursorY.
		let minBandY = Infinity;
		let maxBandBottom = -Infinity;
		for (const [id, pt] of Object.entries(bandPositions)) {
			const h = macroSizeById.get(id)?.height ?? NODE_HEIGHT;
			minBandY = Math.min(minBandY, pt.y);
			maxBandBottom = Math.max(maxBandBottom, pt.y + h);
		}
		if (Number.isFinite(minBandY)) {
			const shift = bandCursorY - minBandY;
			for (const [id, pt] of Object.entries(bandPositions)) {
				macroPositions[id] = { x: pt.x, y: pt.y + shift };
			}
			bandCursorY = maxBandBottom + shift + BAND_GAP;
		}
	}

	// Place any completely soft-only macro items (no hard component) in a final band.
	const unattachedSoft = softMacros.filter((item) => !softBand.has(item.id)).sort(nodeOrder);
	if (unattachedSoft.length > 0) {
		const softPositions: Positions = {};
		placeSoftNearNeighbors(
			unattachedSoft,
			mappedSoftEdges,
			softColumns,
			columnX,
			softPositions,
			macroSizeById
		);
		let minSoftY = Infinity;
		for (const pt of Object.values(softPositions)) minSoftY = Math.min(minSoftY, pt.y);
		const shift = Number.isFinite(minSoftY) ? bandCursorY - minSoftY : bandCursorY;
		for (const [id, pt] of Object.entries(softPositions)) {
			macroPositions[id] = { x: pt.x, y: pt.y + shift };
		}
	}

	// Materialize final node positions & pane rects.
	const positions: Positions = {};
	const panes: Record<string, PaneLayout> = {};
	for (const item of macroItems) {
		const at = macroPositions[item.id] ?? { x: 0, y: 0 };
		const internal = internalLayouts.get(item.id);
		if (internal) {
			positions[item.id] = { x: at.x, y: at.y };
			for (const childKey of internal.children) {
				const rel = internal.rel[childKey] ?? { x: 0, y: 0 };
				positions[childKey] = {
					x: at.x + PANE_PAD_X + rel.x,
					y: at.y + PANE_TOP + rel.y
				};
			}
			panes[item.id] = {
				key: item.id,
				x: at.x,
				y: at.y,
				width: internal.size.width,
				height: internal.size.height,
				children: internal.children
			};
		} else {
			positions[item.id] = at;
		}
	}

	const connectedBounds = bounds(positions, sizes, panes);
	const width = Math.max(NODE_WIDTH, connectedBounds.x + connectedBounds.width);
	const height = Math.max(0, connectedBounds.y + connectedBounds.height);
	const unlinkedY = height > 0 ? height + UNLINKED_GAP : 0;

	const manual = input.free && input.useManual !== false;
	if (manual) {
		for (const node of connected) {
			if (node.x == null || node.y == null) continue;
			positions[node.key] = { x: node.x, y: node.y };
		}
		for (const [phaseKey, pane] of Object.entries(panes)) {
			const updated = paneBounds(
				phaseKey,
				pane.children,
				positions,
				sizes,
				nodeByKey.get(phaseKey)?.title ?? phaseKey,
				statusLabels
					.get(nodeByKey.get(phaseKey)?.kindSlug ?? 'phase')
					?.get(nodeByKey.get(phaseKey)?.status ?? '')
			);
			if (updated) {
				panes[phaseKey] = updated;
				positions[phaseKey] = { x: updated.x, y: updated.y };
			}
		}
	}

	// An unlinked node finds the first free slot, so a stored position for another
	// unlinked node never hides it underneath.
	const placedRects: Array<{ x: number; y: number; width: number; height: number }> = [
		...Object.entries(positions).map(([key, point]) => ({
			x: point.x,
			y: point.y,
			width: sizes[key]?.width ?? NODE_WIDTH,
			height: sizes[key]?.height ?? NODE_HEIGHT
		})),
		...Object.values(panes).map((pane) => ({
			x: pane.x,
			y: pane.y,
			width: pane.width,
			height: pane.height
		}))
	];
	for (const node of unlinked) {
		if (!manual || node.x == null || node.y == null) continue;
		const size = sizes[node.key] ?? { width: NODE_WIDTH, height: NODE_HEIGHT };
		positions[node.key] = { x: node.x, y: node.y };
		placedRects.push({ x: node.x, y: node.y, ...size });
	}
	const unlinkedStrideX = MAX_NODE_WIDTH + COLUMN_GAP;
	const unlinkedCols = Math.max(
		3,
		Math.min(5, Math.floor((width + COLUMN_GAP) / unlinkedStrideX) || 3)
	);
	let unlinkedCol = 0;
	let unlinkedRowY = unlinkedY;
	let unlinkedRowH = NODE_HEIGHT;
	for (const node of [...unlinked].sort(nodeOrder)) {
		if (manual && node.x != null && node.y != null) continue;
		const size = sizes[node.key] ?? { width: NODE_WIDTH, height: NODE_HEIGHT };
		for (;;) {
			const candidate = {
				x: unlinkedCol * unlinkedStrideX,
				y: unlinkedRowY,
				width: size.width,
				height: size.height
			};
			const clash = placedRects.some(
				(rect) =>
					candidate.x < rect.x + rect.width + COLUMN_GAP / 2 &&
					candidate.x + candidate.width + COLUMN_GAP / 2 > rect.x &&
					candidate.y < rect.y + rect.height + ROW_GAP / 2 &&
					candidate.y + candidate.height + ROW_GAP / 2 > rect.y
			);
			unlinkedCol += 1;
			if (clash) {
				if (unlinkedCol >= unlinkedCols) {
					unlinkedCol = 0;
					unlinkedRowY += unlinkedRowH + ROW_GAP;
					unlinkedRowH = NODE_HEIGHT;
				}
				continue;
			}
			positions[node.key] = { x: candidate.x, y: candidate.y };
			placedRects.push(candidate);
			unlinkedRowH = Math.max(unlinkedRowH, size.height);
			if (unlinkedCol >= unlinkedCols) {
				unlinkedCol = 0;
				unlinkedRowY += unlinkedRowH + ROW_GAP;
				unlinkedRowH = NODE_HEIGHT;
			}
			break;
		}
	}

	const total = bounds(positions, sizes, panes);
	return {
		positions,
		sizes,
		panes,
		width: Math.max(width, total.x + total.width),
		height: Math.max(height, total.y + total.height, 0),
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

function partitionWeakComponents(
	items: MacroItem[],
	edges: EdgeDto[],
	focusId: string | null,
	order: (left: MacroItem, right: MacroItem) => number
): MacroItem[][] {
	if (items.length === 0) return [];
	const byId = new Map(items.map((item) => [item.id, item]));
	const adj = new Map<string, string[]>();
	for (const item of items) adj.set(item.id, []);
	for (const edge of edges) {
		if (!byId.has(edge.fromKey) || !byId.has(edge.toKey)) continue;
		adj.get(edge.fromKey)?.push(edge.toKey);
		adj.get(edge.toKey)?.push(edge.fromKey);
	}
	const seen = new Set<string>();
	const groups: MacroItem[][] = [];
	for (const item of items) {
		if (seen.has(item.id)) continue;
		const group: MacroItem[] = [];
		const queue = [item.id];
		seen.add(item.id);
		for (let i = 0; i < queue.length; i += 1) {
			const id = queue[i]!;
			const found = byId.get(id);
			if (found) group.push(found);
			for (const next of adj.get(id) ?? []) {
				if (seen.has(next)) continue;
				seen.add(next);
				queue.push(next);
			}
		}
		group.sort(order);
		groups.push(group);
	}
	groups.sort((left, right) => {
		const leftFocus = focusId ? left.some((item) => item.id === focusId) : false;
		const rightFocus = focusId ? right.some((item) => item.id === focusId) : false;
		if (leftFocus !== rightFocus) return leftFocus ? -1 : 1;
		if (left.length !== right.length) return right.length - left.length;
		return order(left[0]!, right[0]!);
	});
	return groups;
}

function assignSoftBands(
	edges: EdgeDto[],
	hardKeys: Set<string>,
	hardBands: Map<string, number>
): Map<string, number> {
	const adj = new Map<string, string[]>();
	for (const edge of edges) {
		const a = adj.get(edge.fromKey) ?? [];
		a.push(edge.toKey);
		adj.set(edge.fromKey, a);
		const b = adj.get(edge.toKey) ?? [];
		b.push(edge.fromKey);
		adj.set(edge.toKey, b);
	}
	const bands = new Map<string, number>();
	const queue: string[] = [];
	for (const key of hardKeys) {
		const b = hardBands.get(key);
		if (b !== undefined) {
			bands.set(key, b);
			queue.push(key);
		}
	}
	for (let i = 0; i < queue.length; i += 1) {
		const current = queue[i]!;
		const b = bands.get(current)!;
		for (const neighbor of adj.get(current) ?? []) {
			if (bands.has(neighbor)) continue;
			bands.set(neighbor, b);
			queue.push(neighbor);
		}
	}
	return bands;
}

function barycenterSweep(
	maxLayer: number,
	buckets: Map<number, string[]>,
	hardPreds: Map<string, string[]>,
	hardOuts: Map<string, string[]>,
	component: Map<string, number>,
	anchorId?: string
): void {
	if (maxLayer <= 0) return;
	const indexOf = new Map<string, number>();
	const refreshIndex = () => {
		for (let l = 0; l <= maxLayer; l += 1) {
			(buckets.get(l) ?? []).forEach((id, idx) => indexOf.set(id, idx));
		}
	};
	refreshIndex();
	for (let pass = 0; pass < 3; pass += 1) {
		for (let l = 1; l <= maxLayer; l += 1) {
			const bucket = buckets.get(l);
			if (!bucket || bucket.length <= 1) continue;
			bucket.sort((a, b) => {
				if (a === anchorId) return 1;
				if (b === anchorId) return -1;
				const pa = (hardPreds.get(a) ?? []).filter((p) => component.get(p) !== component.get(a));
				const pb = (hardPreds.get(b) ?? []).filter((p) => component.get(p) !== component.get(b));
				const ba =
					pa.length > 0 ? pa.reduce((s, p) => s + (indexOf.get(p) ?? 0), 0) / pa.length : Infinity;
				const bb =
					pb.length > 0 ? pb.reduce((s, p) => s + (indexOf.get(p) ?? 0), 0) / pb.length : Infinity;
				if (ba !== bb && Number.isFinite(ba) && Number.isFinite(bb)) return ba - bb;
				return (indexOf.get(a) ?? 0) - (indexOf.get(b) ?? 0);
			});
			refreshIndex();
		}
		for (let l = maxLayer - 1; l >= 0; l -= 1) {
			const bucket = buckets.get(l);
			if (!bucket || bucket.length <= 1) continue;
			bucket.sort((a, b) => {
				if (a === anchorId) return 1;
				if (b === anchorId) return -1;
				const oa = (hardOuts.get(a) ?? []).filter((t) => component.get(t) !== component.get(a));
				const ob = (hardOuts.get(b) ?? []).filter((t) => component.get(t) !== component.get(b));
				const ba =
					oa.length > 0 ? oa.reduce((s, t) => s + (indexOf.get(t) ?? 0), 0) / oa.length : Infinity;
				const bb =
					ob.length > 0 ? ob.reduce((s, t) => s + (indexOf.get(t) ?? 0), 0) / ob.length : Infinity;
				if (ba !== bb && Number.isFinite(ba) && Number.isFinite(bb)) return ba - bb;
				return (indexOf.get(a) ?? 0) - (indexOf.get(b) ?? 0);
			});
			refreshIndex();
		}
	}
}

function placeSoftNearNeighbors(
	softItems: MacroItem[],
	edges: EdgeDto[],
	softColumns: Map<string, number>,
	columnX: number[],
	positions: Positions,
	sizeById: Map<string, Size>
): void {
	if (softItems.length === 0) return;
	const neighbors = new Map<string, Array<{ key: string; outgoing: boolean }>>();
	for (const item of softItems) neighbors.set(item.id, []);
	for (const edge of edges) {
		neighbors.get(edge.fromKey)?.push({ key: edge.toKey, outgoing: true });
		neighbors.get(edge.toKey)?.push({ key: edge.fromKey, outgoing: false });
	}
	const boxesByCol = new Map<number, Array<{ start: number; end: number }>>();
	for (const [key, pt] of Object.entries(positions)) {
		const col = softColumns.get(key) ?? 0;
		const h = sizeById.get(key)?.height ?? NODE_HEIGHT;
		const list = boxesByCol.get(col) ?? [];
		list.push({ start: pt.y, end: pt.y + h });
		boxesByCol.set(col, list);
	}
	const overlaps = (col: number, y: number, h: number): boolean =>
		(boxesByCol.get(col) ?? []).some((box) => y < box.end + ROW_GAP && y + h + ROW_GAP > box.start);

	for (const item of softItems) {
		const col = softColumns.get(item.id) ?? 0;
		const h = item.size.height;
		const colBoxes = boxesByCol.get(col) ?? [];
		const colBottom = colBoxes.reduce((max, box) => Math.max(max, box.end + ROW_GAP), 0);
		const linked = (neighbors.get(item.id) ?? []).filter((n) => positions[n.key] !== undefined);
		const candidates: number[] = [];
		for (const ref of linked) {
			const pt = positions[ref.key]!;
			const refH = sizeById.get(ref.key)?.height ?? NODE_HEIGHT;
			if (ref.outgoing) {
				candidates.push(pt.y - h - ROW_GAP, pt.y + refH + ROW_GAP);
			} else {
				candidates.push(pt.y + refH + ROW_GAP, pt.y - h - ROW_GAP);
			}
		}
		candidates.push(colBottom);
		let chosenY = colBottom;
		for (const y of candidates) {
			if (!overlaps(col, y, h)) {
				chosenY = y;
				break;
			}
		}
		positions[item.id] = { x: columnX[col] ?? 0, y: chosenY };
		colBoxes.push({ start: chosenY, end: chosenY + h });
		boxesByCol.set(col, colBoxes);
	}
}

function extractPhaseGroups(
	nodes: NodeDto[],
	edges: EdgeDto[]
): { phaseChildren: Map<string, NodeDto[]>; childToPhase: Map<string, string> } {
	const nodeByKey = new Map(nodes.map((node) => [node.key, node]));
	const phaseKeys = new Set(nodes.filter((n) => n.kindSlug === 'phase').map((n) => n.key));
	const phaseChildren = new Map<string, NodeDto[]>();
	const childToPhase = new Map<string, string>();
	for (const edge of edges) {
		if (edge.kindSlug !== 'contains') continue;
		if (!phaseKeys.has(edge.fromKey) || phaseKeys.has(edge.toKey) || edge.fromKey === edge.toKey)
			continue;
		if (childToPhase.has(edge.toKey)) continue;
		const child = nodeByKey.get(edge.toKey);
		if (!child) continue;
		childToPhase.set(edge.toKey, edge.fromKey);
		const list = phaseChildren.get(edge.fromKey) ?? [];
		list.push(child);
		phaseChildren.set(edge.fromKey, list);
	}
	return { phaseChildren, childToPhase };
}

function layoutPhaseInternal(
	phaseNode: NodeDto,
	phaseStatusLabel: string,
	children: NodeDto[],
	hardEdges: EdgeDto[],
	sizes: Record<string, Size>,
	order: (left: NodeDto, right: NodeDto) => number
): { rel: Record<string, Point>; size: Size; children: string[] } {
	const childSet = new Set(children.map((c) => c.key));
	const intraEdges = hardEdges.filter(
		(edge) => childSet.has(edge.fromKey) && childSet.has(edge.toKey)
	);
	const intraHardKeys = new Set(intraEdges.flatMap((edge) => [edge.fromKey, edge.toKey]));
	const hardChildren = children.filter((child) => intraHardKeys.has(child.key));
	const looseChildren = children.filter((child) => !intraHardKeys.has(child.key)).sort(order);

	const rel: Record<string, Point> = {};
	const cells = new Map<string, { row: number; lane: number }>();
	const occupied = new Set<string>();
	const cellKey = (row: number, lane: number) => `${row}:${lane}`;

	if (hardChildren.length > 0) {
		const intraGraph: Graph = { nodes: hardChildren, hard: intraEdges, linked: intraHardKeys };
		const comp = collapse(intraGraph, hardChildren);
		const { layers: depths, hardPreds } = rankTopDown(intraGraph, hardChildren, comp);
		const hardOuts = new Map<string, string[]>();
		for (const child of hardChildren) hardOuts.set(child.key, []);
		for (const edge of intraEdges) hardOuts.get(edge.fromKey)?.push(edge.toKey);
		const maxRow = Math.max(0, ...depths.values());

		const rowBuckets = new Map<number, NodeDto[]>();
		for (let row = 0; row <= maxRow; row += 1) {
			rowBuckets.set(
				row,
				hardChildren.filter((child) => (depths.get(child.key) ?? 0) === row).sort(order)
			);
		}
		// Forward/backward lane index sweeps reduce intra-phase crossings.
		const indexOf = new Map<string, number>();
		const refreshIndex = () => {
			for (let row = 0; row <= maxRow; row += 1) {
				(rowBuckets.get(row) ?? []).forEach((n, idx) => indexOf.set(n.key, idx));
			}
		};
		refreshIndex();
		for (let pass = 0; pass < 3; pass += 1) {
			for (let row = 1; row <= maxRow; row += 1) {
				const list = rowBuckets.get(row) ?? [];
				list.sort((a, b) => {
					const pa = (hardPreds.get(a.key) ?? []).filter((p) => comp.get(p) !== comp.get(a.key));
					const pb = (hardPreds.get(b.key) ?? []).filter((p) => comp.get(p) !== comp.get(b.key));
					const ba =
						pa.length > 0
							? pa.reduce((s, p) => s + (indexOf.get(p) ?? 0), 0) / pa.length
							: Infinity;
					const bb =
						pb.length > 0
							? pb.reduce((s, p) => s + (indexOf.get(p) ?? 0), 0) / pb.length
							: Infinity;
					if (ba !== bb && Number.isFinite(ba) && Number.isFinite(bb)) return ba - bb;
					return (indexOf.get(a.key) ?? 0) - (indexOf.get(b.key) ?? 0);
				});
				refreshIndex();
			}
			for (let row = maxRow - 1; row >= 0; row -= 1) {
				const list = rowBuckets.get(row) ?? [];
				list.sort((a, b) => {
					const oa = (hardOuts.get(a.key) ?? []).filter((t) => comp.get(t) !== comp.get(a.key));
					const ob = (hardOuts.get(b.key) ?? []).filter((t) => comp.get(t) !== comp.get(b.key));
					const ba =
						oa.length > 0
							? oa.reduce((s, t) => s + (indexOf.get(t) ?? 0), 0) / oa.length
							: Infinity;
					const bb =
						ob.length > 0
							? ob.reduce((s, t) => s + (indexOf.get(t) ?? 0), 0) / ob.length
							: Infinity;
					if (ba !== bb && Number.isFinite(ba) && Number.isFinite(bb)) return ba - bb;
					return (indexOf.get(a.key) ?? 0) - (indexOf.get(b.key) ?? 0);
				});
				refreshIndex();
			}
		}

		for (let row = 0; row <= maxRow; row += 1) {
			const rowNodes = rowBuckets.get(row) ?? [];
			for (const child of rowNodes) {
				const preds = (hardPreds.get(child.key) ?? []).filter(
					(p) => comp.get(p) !== comp.get(child.key)
				);
				const preferred =
					preds.length > 0 ? Math.min(...preds.map((p) => cells.get(p)?.lane ?? 0)) : 0;
				let lane = preferred;
				const targetRow = row;
				while (occupied.has(cellKey(targetRow, lane))) {
					lane += 1;
				}
				cells.set(child.key, { row: targetRow, lane });
				occupied.add(cellKey(targetRow, lane));
			}
		}
	}

	// Place loose (no intra-phase hard edges) children into a compact sub-grid below any hard rows.
	if (looseChildren.length > 0) {
		const startRow =
			cells.size > 0 ? Math.max(...[...cells.values()].map((cell) => cell.row)) + 1 : 0;
		const existingCols =
			cells.size > 0 ? Math.max(...[...cells.values()].map((cell) => cell.lane)) + 1 : 0;
		const gridCols = Math.max(
			existingCols,
			Math.min(3, Math.ceil(Math.sqrt(looseChildren.length)))
		);
		looseChildren.forEach((child, index) => {
			const row = startRow + Math.floor(index / gridCols);
			const lane = index % gridCols;
			cells.set(child.key, { row, lane });
		});
	}

	// Fold tall internal phase chains (> 4 rows) into compact side-by-side columns so phases aren't skyscrapers.
	const rawMaxRow = Math.max(0, ...[...cells.values()].map((cell) => cell.row));
	if (rawMaxRow >= 4) {
		const rowLimit = rawMaxRow >= 5 ? 3 : 4;
		const rawLaneSpan = Math.max(0, ...[...cells.values()].map((cell) => cell.lane)) + 1;
		const foldedOccupied = new Set<string>();
		const folded = new Map<string, { row: number; lane: number }>();
		const byCell = [...cells.entries()].sort(
			(a, b) => a[1].row - b[1].row || a[1].lane - b[1].lane
		);
		for (const [key, cell] of byCell) {
			const block = Math.floor(cell.row / rowLimit);
			const newRow = cell.row % rowLimit;
			let newLane = cell.lane + block * rawLaneSpan;
			while (foldedOccupied.has(cellKey(newRow, newLane))) {
				newLane += 1;
			}
			folded.set(key, { row: newRow, lane: newLane });
			foldedOccupied.add(cellKey(newRow, newLane));
		}
		for (const [key, cell] of folded) cells.set(key, cell);
	}

	// Convert (row, lane) grid into tight coordinates using actual child node widths & heights.
	const maxLane = Math.max(0, ...[...cells.values()].map((cell) => cell.lane));
	const maxRow = Math.max(0, ...[...cells.values()].map((cell) => cell.row));
	const laneWidths = new Array<number>(maxLane + 1).fill(0);
	const rowHeights = new Array<number>(maxRow + 1).fill(0);
	for (const child of children) {
		const cell = cells.get(child.key) ?? { row: 0, lane: 0 };
		const size = sizes[child.key] ?? { width: NODE_WIDTH, height: NODE_HEIGHT };
		laneWidths[cell.lane] = Math.max(laneWidths[cell.lane] ?? 0, size.width);
		rowHeights[cell.row] = Math.max(rowHeights[cell.row] ?? 0, size.height);
	}
	const laneX = new Array<number>(maxLane + 1).fill(0);
	let x = 0;
	for (let lane = 0; lane <= maxLane; lane += 1) {
		laneX[lane] = x;
		if ((laneWidths[lane] ?? 0) > 0) x += (laneWidths[lane] ?? 0) + PANE_COL_GAP;
	}
	const rowY = new Array<number>(maxRow + 1).fill(0);
	let y = 0;
	for (let row = 0; row <= maxRow; row += 1) {
		rowY[row] = y;
		if ((rowHeights[row] ?? 0) > 0) y += (rowHeights[row] ?? 0) + PANE_ROW_GAP;
	}

	let innerWidth = 0;
	let innerHeight = 0;
	for (const child of children) {
		const cell = cells.get(child.key) ?? { row: 0, lane: 0 };
		const size = sizes[child.key] ?? { width: NODE_WIDTH, height: NODE_HEIGHT };
		const px = laneX[cell.lane] ?? 0;
		const py = rowY[cell.row] ?? 0;
		rel[child.key] = { x: px, y: py };
		innerWidth = Math.max(innerWidth, px + size.width);
		innerHeight = Math.max(innerHeight, py + size.height);
	}

	const headerMinWidth = Math.min(
		240,
		Math.max(144, Math.ceil(measureTextWidth(phaseNode.title) + phaseStatusLabel.length * 6.8 + 68))
	);
	const width = Math.max(innerWidth + PANE_PAD_X * 2, headerMinWidth);
	const extraPadX = Math.max(0, Math.floor((width - PANE_PAD_X * 2 - innerWidth) / 2));
	if (extraPadX > 0) {
		for (const pt of Object.values(rel)) pt.x += extraPadX;
	}
	const height = PANE_TOP + innerHeight + PANE_PAD_BOTTOM;
	return { rel, size: { width, height }, children: children.map((c) => c.key) };
}

/** Live bounding box for a Phase Pane wrapping arbitrary (e.g. manually moved) child positions. */
export function paneBounds(
	key: string,
	children: string[],
	positions: Positions,
	sizes: Record<string, Size>,
	phaseTitle = key,
	phaseStatusLabel = ''
): PaneLayout | null {
	let minX = Infinity;
	let minY = Infinity;
	let maxX = -Infinity;
	let maxY = -Infinity;
	for (const childKey of children) {
		const pt = positions[childKey];
		if (!pt) continue;
		const sz = sizes[childKey] ?? { width: NODE_WIDTH, height: NODE_HEIGHT };
		minX = Math.min(minX, pt.x);
		minY = Math.min(minY, pt.y);
		maxX = Math.max(maxX, pt.x + sz.width);
		maxY = Math.max(maxY, pt.y + sz.height);
	}
	if (!Number.isFinite(minX)) return null;
	const headerMinWidth = Math.min(
		240,
		Math.max(144, Math.ceil(measureTextWidth(phaseTitle) + phaseStatusLabel.length * 6.8 + 68))
	);
	const width = Math.max(maxX - minX + PANE_PAD_X * 2, headerMinWidth);
	const height = maxY - minY + PANE_TOP + PANE_PAD_BOTTOM;
	return {
		key,
		x: minX - PANE_PAD_X,
		y: minY - PANE_TOP,
		width,
		height,
		children
	};
}

function rankTopDown(
	graph: Graph,
	nodes: NodeDto[],
	component: Map<string, number>
): {
	layers: Map<string, number>;
	hardPreds: Map<string, string[]>;
} {
	const componentCount = nodes.length === 0 ? 0 : Math.max(-1, ...component.values()) + 1;
	const outgoing = new Map<number, Set<number>>();
	const incoming = new Map<number, Set<number>>();
	const hardPreds = new Map<string, string[]>();
	for (const node of nodes) hardPreds.set(node.key, []);
	for (let index = 0; index < componentCount; index += 1) {
		outgoing.set(index, new Set());
		incoming.set(index, new Set());
	}
	for (const edge of graph.hard) {
		hardPreds.get(edge.toKey)?.push(edge.fromKey);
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
	const layers = new Map<string, number>();
	for (const node of nodes) {
		const group = component.get(node.key);
		if (group !== undefined) layers.set(node.key, depth.get(group) ?? 0);
	}
	return { layers, hardPreds };
}

function assignSoftColumns(
	edges: EdgeDto[],
	hardKeys: Set<string>,
	hardLayers: Map<string, number>
): Map<string, number> {
	const adj = new Map<string, string[]>();
	for (const edge of edges) {
		const fromList = adj.get(edge.fromKey) ?? [];
		fromList.push(edge.toKey);
		adj.set(edge.fromKey, fromList);
		const toList = adj.get(edge.toKey) ?? [];
		toList.push(edge.fromKey);
		adj.set(edge.toKey, toList);
	}
	const cols = new Map<string, number>();
	const queue: string[] = [];
	for (const key of hardKeys) {
		cols.set(key, hardLayers.get(key) ?? 0);
		queue.push(key);
	}
	for (let index = 0; index < queue.length; index += 1) {
		const current = queue[index];
		if (!current) continue;
		const col = cols.get(current) ?? 0;
		for (const neighbor of adj.get(current) ?? []) {
			if (cols.has(neighbor)) continue;
			cols.set(neighbor, col);
			queue.push(neighbor);
		}
	}
	return cols;
}

function build(input: LayoutInput, childToPhase: Map<string, string>): Graph {
	const kinds = new Map(input.edgeKinds.map((kind) => [kind.slug, kind.style]));
	const hard = input.edges
		.filter((edge) => {
			if (kinds.get(edge.kindSlug) !== 'solid') return false;
			if (edge.kindSlug === 'contains' && childToPhase.get(edge.toKey) === edge.fromKey)
				return false;
			return true;
		})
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
	nodes: NodeDto[],
	component: Map<string, number>
): {
	layers: Map<string, number>;
	ranks: Map<string, number>;
	hardPreds: Map<string, string[]>;
	hardOuts: Map<string, string[]>;
} {
	const componentCount = nodes.length === 0 ? 0 : Math.max(-1, ...component.values()) + 1;
	const outgoing = new Map<number, Set<number>>();
	const incoming = new Map<number, Set<number>>();
	const hardPreds = new Map<string, string[]>();
	const hardOuts = new Map<string, string[]>();
	for (const node of nodes) {
		hardPreds.set(node.key, []);
		hardOuts.set(node.key, []);
	}
	for (let index = 0; index < componentCount; index += 1) {
		outgoing.set(index, new Set());
		incoming.set(index, new Set());
	}
	for (const edge of graph.hard) {
		hardPreds.get(edge.toKey)?.push(edge.fromKey);
		hardOuts.get(edge.fromKey)?.push(edge.toKey);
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
	const alap = new Map<number, number>();
	for (const current of [...order].reverse()) {
		const targets = [...(outgoing.get(current) ?? [])];
		rank.set(
			current,
			targets.length === 0 ? 0 : Math.max(...targets.map((target) => (rank.get(target) ?? 0) + 1))
		);
		alap.set(
			current,
			targets.length === 0
				? (depth.get(current) ?? 0)
				: Math.min(...targets.map((target) => (alap.get(target) ?? 0) - 1))
		);
	}

	const layers = new Map<string, number>();
	const ranks = new Map<string, number>();
	for (const node of nodes) {
		const group = component.get(node.key);
		if (group === undefined) continue;
		layers.set(node.key, alap.get(group) ?? 0);
		ranks.set(node.key, rank.get(group) ?? 0);
	}
	return { layers, ranks, hardPreds, hardOuts };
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
export function bounds(
	positions: Positions,
	sizes: Record<string, Size> = {},
	panes: Record<string, PaneLayout> = {}
): {
	x: number;
	y: number;
	width: number;
	height: number;
} {
	const entries = Object.entries(positions);
	const paneEntries = Object.values(panes);
	if (entries.length === 0 && paneEntries.length === 0) return { x: 0, y: 0, width: 0, height: 0 };
	let minX = Infinity;
	let minY = Infinity;
	let maxX = -Infinity;
	let maxY = -Infinity;
	for (const [key, point] of entries) {
		const size = sizes[key];
		const w = size?.width ?? NODE_WIDTH;
		const h = size?.height ?? NODE_HEIGHT;
		minX = Math.min(minX, point.x);
		minY = Math.min(minY, point.y);
		maxX = Math.max(maxX, point.x + w);
		maxY = Math.max(maxY, point.y + h);
	}
	for (const pane of paneEntries) {
		minX = Math.min(minX, pane.x);
		minY = Math.min(minY, pane.y);
		maxX = Math.max(maxX, pane.x + pane.width);
		maxY = Math.max(maxY, pane.y + pane.height);
	}
	return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}
