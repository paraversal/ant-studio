<script lang="ts">
	import { onMount, tick, type Snippet } from 'svelte';
	import Button from './Button.svelte';
	import KindIcon from './KindIcon.svelte';
	import type { GraphDto, NodeDto } from '#lib/ipc/bindings';
	import type { PaneLayout, Positions, Size } from '#lib/graph/layout';
	import { NODE_HEIGHT, NODE_WIDTH, bounds, nodeSize, paneBounds } from '#lib/graph/layout';
	import { edgeKindOf, kindLabel, stateToneOf, statusLabel } from '#lib/graph/model';

	let {
		graph,
		positions,
		sizes = {},
		selectedKey = null,
		pathKeys = [],
		visible,
		unlinked = [],
		linkMode = false,
		linkSource = null,
		fitToken = 0,
		onselect,
		onopen,
		onmove,
		onmovegroup,
		layoutControls
	}: {
		graph: GraphDto;
		positions: Positions;
		sizes?: Record<string, Size>;
		selectedKey?: string | null;
		pathKeys?: string[];
		visible: Set<string>;
		unlinked?: string[];
		linkMode?: boolean;
		linkSource?: string | null;
		fitToken?: number;
		onselect: (key: string) => void;
		onopen: (key: string) => void;
		layoutControls?: Snippet;
		onmove: (key: string, x: number, y: number) => void;
		onmovegroup?: (moves: Array<{ key: string; x: number; y: number }>) => void;
	} = $props();

	const MIN_SCALE = 0.1;
	const MAX_SCALE = 2;

	let container: HTMLDivElement;
	let scale = $state(1);
	let offset = $state({ x: 0, y: 0 });
	let pan = $state<{ id: number; x: number; y: number; ox: number; oy: number } | null>(null);
	let drag = $state<{
		keys: Set<string>;
		id: number;
		dx: number;
		dy: number;
		bx: number;
		by: number;
		moved: boolean;
	} | null>(null);
	let suppressClick = false;
	let pickedEdge = $state<number | null>(null);
	let hovered = $state<number | null>(null);

	const nodeLookup = $derived(new Map(graph.nodes.map((node) => [node.key, node])));
	const kindIconMap = $derived(new Map(graph.kinds.map((kind) => [kind.slug, kind.icon])));
	const shown = $derived(graph.nodes.filter((node) => visible.has(node.key)));
	const shownKeys = $derived(new Set(shown.map((node) => node.key)));
	const pathSet = $derived(new Set(pathKeys));

	const sizeMap = $derived.by(() => {
		const next: Record<string, Size> = {};
		for (const node of graph.nodes) {
			next[node.key] = sizes[node.key] ?? nodeSize(node, statusLabel(graph, node));
		}
		return next;
	});

	const phaseGroups = $derived.by(() => {
		const phaseKeys = new Set(
			graph.nodes.filter((node) => node.kindSlug === 'phase').map((node) => node.key)
		);
		const phaseChildren = new Map<string, string[]>();
		const childToPhase = new Map<string, string>();
		for (const edge of graph.edges) {
			if (edge.kindSlug !== 'contains') continue;
			if (!phaseKeys.has(edge.fromKey) || phaseKeys.has(edge.toKey) || edge.fromKey === edge.toKey)
				continue;
			if (childToPhase.has(edge.toKey)) continue;
			childToPhase.set(edge.toKey, edge.fromKey);
			const list = phaseChildren.get(edge.fromKey) ?? [];
			list.push(edge.toKey);
			phaseChildren.set(edge.fromKey, list);
		}
		return { phaseChildren, childToPhase };
	});

	function basePoint(key: string): { x: number; y: number } {
		return positions[key] ?? { x: 0, y: 0 };
	}

	function point(node: NodeDto): { x: number; y: number } {
		const at = basePoint(node.key);
		if (drag && drag.keys.has(node.key)) {
			return { x: at.x + drag.dx, y: at.y + drag.dy };
		}
		return at;
	}

	function sizeOf(node: NodeDto): Size {
		return sizeMap[node.key] ?? { width: NODE_WIDTH, height: NODE_HEIGHT };
	}

	const activePanes = $derived.by(() => {
		const map = new Map<string, PaneLayout>();
		for (const node of shown) {
			if (node.kindSlug !== 'phase') continue;
			const children = (phaseGroups.phaseChildren.get(node.key) ?? []).filter((key) =>
				visible.has(key)
			);
			if (children.length === 0) continue;
			const livePositions: Positions = {};
			for (const childKey of children) {
				const child = nodeLookup.get(childKey);
				if (child) livePositions[childKey] = point(child);
			}
			const rect = paneBounds(
				node.key,
				children,
				livePositions,
				sizeMap,
				node.title,
				statusLabel(graph, node)
			);
			if (rect) map.set(node.key, rect);
		}
		return map;
	});

	const visibleCards = $derived(shown.filter((node) => !activePanes.has(node.key)));

	const edges = $derived(
		graph.edges.filter((edge) => {
			if (!shownKeys.has(edge.fromKey) || !shownKeys.has(edge.toKey)) return false;
			if (
				edge.kindSlug === 'contains' &&
				activePanes.has(edge.fromKey) &&
				phaseGroups.childToPhase.get(edge.toKey) === edge.fromKey
			) {
				return false;
			}
			return true;
		})
	);

	const loose = $derived(unlinked.filter((key) => visible.has(key)));

	function boxOf(node: NodeDto): { x: number; y: number; width: number; height: number } {
		const pane = activePanes.get(node.key);
		if (pane) return pane;
		const at = point(node);
		const size = sizeOf(node);
		return { x: at.x, y: at.y, width: size.width, height: size.height };
	}

	function center(node: NodeDto): { x: number; y: number } {
		const box = boxOf(node);
		return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
	}

	function anchor(node: NodeDto, toward: { x: number; y: number }): { x: number; y: number } {
		const box = boxOf(node);
		const at = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
		const dx = toward.x - at.x;
		const dy = toward.y - at.y;
		const length = Math.hypot(dx, dy) || 1;
		const ux = dx / length;
		const uy = dy / length;
		const halfW = box.width / 2 + 2;
		const halfH = box.height / 2 + 2;
		const t = Math.min(
			Math.abs(ux) < 0.0001 ? Infinity : halfW / Math.abs(ux),
			Math.abs(uy) < 0.0001 ? Infinity : halfH / Math.abs(uy)
		);
		return { x: at.x + ux * t, y: at.y + uy * t };
	}

	function fit(): void {
		if (!container) return;
		const visiblePositions: Positions = {};
		const visibleSizes: Record<string, Size> = {};
		for (const node of visibleCards) {
			const at = positions[node.key];
			if (at) visiblePositions[node.key] = at;
			visibleSizes[node.key] = sizeOf(node);
		}
		const visiblePanes: Record<string, PaneLayout> = {};
		for (const [key, pane] of activePanes) visiblePanes[key] = pane;
		const box = bounds(visiblePositions, visibleSizes, visiblePanes);
		const width = Math.max(1, container.clientWidth - 96);
		const height = Math.max(1, container.clientHeight - 96);
		const next = Math.min(
			1.4,
			Math.max(
				MIN_SCALE,
				Math.min(width / Math.max(1, box.width), height / Math.max(1, box.height))
			)
		);
		scale = next;
		offset = {
			x: (container.clientWidth - box.width * next) / 2 - box.x * next,
			y: (container.clientHeight - box.height * next) / 2 - box.y * next
		};
	}

	function zoom(factor: number): void {
		if (!container) return;
		const cx = container.clientWidth / 2;
		const cy = container.clientHeight / 2;
		const next = Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale * factor));
		offset = {
			x: cx - ((cx - offset.x) / scale) * next,
			y: cy - ((cy - offset.y) / scale) * next
		};
		scale = next;
	}

	$effect(() => {
		void fitToken;
		if (fitToken > 0) void tick().then(fit);
	});

	onMount(() => {
		let width = 0;
		let height = 0;
		const observer = new ResizeObserver(() => {
			if (!container) return;
			const nextWidth = container.clientWidth;
			const nextHeight = container.clientHeight;
			if (width === 0 || height === 0) {
				width = nextWidth;
				height = nextHeight;
				return;
			}
			if (nextWidth === width && nextHeight === height) return;
			width = nextWidth;
			height = nextHeight;
			fit();
		});
		observer.observe(container);
		return () => observer.disconnect();
	});

	function planeDown(event: PointerEvent): void {
		if (event.button !== 0) return;
		const target = event.target as Element | null;
		if (target?.closest('button, a, input, select, textarea, .edge')) return;
		pickedEdge = null;
		pan = {
			id: event.pointerId,
			x: event.clientX,
			y: event.clientY,
			ox: offset.x,
			oy: offset.y
		};
		(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
	}

	function planeMove(event: PointerEvent): void {
		if (!pan || pan.id !== event.pointerId) return;
		offset = {
			x: pan.ox + event.clientX - pan.x,
			y: pan.oy + event.clientY - pan.y
		};
	}

	function planeUp(event: PointerEvent): void {
		if (!pan || pan.id !== event.pointerId) return;
		pan = null;
	}

	function startDrag(event: PointerEvent, keys: string[]): void {
		if (event.button !== 0) return;
		event.stopPropagation();
		suppressClick = false;
		drag = {
			keys: new Set(keys),
			id: event.pointerId,
			dx: 0,
			dy: 0,
			bx: event.clientX,
			by: event.clientY,
			moved: false
		};
		(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
	}

	function cardDown(event: PointerEvent, node: NodeDto): void {
		startDrag(event, [node.key]);
	}

	function paneDown(event: PointerEvent, node: NodeDto): void {
		const children = phaseGroups.phaseChildren.get(node.key) ?? [];
		startDrag(event, [node.key, ...children]);
	}

	function nodeMove(event: PointerEvent): void {
		if (!drag || drag.id !== event.pointerId) return;
		const dx = event.clientX - drag.bx;
		const dy = event.clientY - drag.by;
		if (!drag.moved && Math.hypot(dx, dy) < 4) return;
		drag = {
			...drag,
			moved: true,
			dx: drag.dx + dx / scale,
			dy: drag.dy + dy / scale,
			bx: event.clientX,
			by: event.clientY
		};
	}

	function nodeUp(event: PointerEvent, primaryKey: string): void {
		if (!drag || drag.id !== event.pointerId) return;
		const finished = drag;
		drag = null;
		if (!finished.moved) return;
		suppressClick = true;
		if (finished.keys.size === 1) {
			const base = basePoint(primaryKey);
			onmove(primaryKey, Math.round(base.x + finished.dx), Math.round(base.y + finished.dy));
			return;
		}
		const moves = [...finished.keys].map((key) => {
			const base = basePoint(key);
			return {
				key,
				x: Math.round(base.x + finished.dx),
				y: Math.round(base.y + finished.dy)
			};
		});
		if (onmovegroup) {
			onmovegroup(moves);
		} else {
			const primary = moves.find((item) => item.key === primaryKey) ?? moves[0];
			if (primary) onmove(primary.key, primary.x, primary.y);
		}
	}

	function wheel(node: HTMLElement): { destroy: () => void } {
		const handler = (event: WheelEvent): void => {
			event.preventDefault();
			if (event.ctrlKey || event.metaKey) {
				const next = Math.min(
					MAX_SCALE,
					Math.max(MIN_SCALE, scale * Math.exp(-event.deltaY * 0.01))
				);
				const box = container?.getBoundingClientRect();
				const x = event.clientX - (box?.left ?? 0);
				const y = event.clientY - (box?.top ?? 0);
				offset = {
					x: x - ((x - offset.x) / scale) * next,
					y: y - ((y - offset.y) / scale) * next
				};
				scale = next;
			} else {
				offset = { x: offset.x - event.deltaX, y: offset.y - event.deltaY };
			}
		};
		node.addEventListener('wheel', handler, { passive: false });
		return { destroy: () => node.removeEventListener('wheel', handler) };
	}
</script>

<div
	class="plane"
	class:linking={linkMode}
	role="application"
	aria-label="Graph"
	bind:this={container}
	use:wheel
	onpointerdown={planeDown}
	onpointermove={planeMove}
	onpointerup={planeUp}
	onpointercancel={planeUp}
>
	<div class="world" style:transform={`translate(${offset.x}px, ${offset.y}px) scale(${scale})`}>
		{#each [...activePanes.values()] as pane (pane.key)}
			{@const node = nodeLookup.get(pane.key)}
			{#if node}
				{@const state = stateToneOf(graph, node)}
				<div
					class="pane"
					data-state={state}
					data-kind={node.kindSlug}
					class:selected={selectedKey === node.key}
					class:source={linkSource === node.key}
					class:on-path={pathSet.has(node.key)}
					class:dragging={drag !== null && drag.keys.has(node.key) && drag.moved}
					style:transform={`translate(${pane.x}px, ${pane.y}px)`}
					style:width={`${pane.width}px`}
					style:height={`${pane.height}px`}
				>
					<button
						type="button"
						class="pane-header"
						data-node-key={node.key}
						aria-label={`${node.title}, ${kindLabel(graph, node.kindSlug)}, ${statusLabel(graph, node)}`}
						aria-pressed={selectedKey === node.key}
						title={`${node.title} (${kindLabel(graph, node.kindSlug)})`}
						onpointerdown={(event) => paneDown(event, node)}
						onpointermove={nodeMove}
						onpointerup={(event) => nodeUp(event, node.key)}
						onpointercancel={() => {
							drag = null;
						}}
						onclick={() => {
							if (!suppressClick) onselect(node.key);
							suppressClick = false;
						}}
						ondblclick={() => onopen(node.key)}
						onkeydown={(event) => {
							if (event.key === 'Enter') {
								event.preventDefault();
								onopen(node.key);
							}
						}}
					>
						<span class="kind-mark" title={kindLabel(graph, node.kindSlug)}>
							<KindIcon name={kindIconMap.get(node.kindSlug) ?? ''} size={13} />
						</span>
						<span class="pane-title">{node.title}</span>
						<span class="pane-status">
							<span class="state-dot"></span>
							<span>{statusLabel(graph, node)}</span>
						</span>
					</button>
				</div>
			{/if}
		{/each}

		<svg class="edges" width="100%" height="100%" aria-hidden="true">
			<defs>
				<marker
					id="arrow"
					viewBox="0 0 8 8"
					refX="7"
					refY="4"
					markerWidth="8"
					markerHeight="8"
					orient="auto"
				>
					<path class="arrow" d="M0 0 L8 4 L0 8 z" />
				</marker>
				<marker
					id="arrow-accent"
					viewBox="0 0 8 8"
					refX="7"
					refY="4"
					markerWidth="8"
					markerHeight="8"
					orient="auto"
				>
					<path class="arrow-accent" d="M0 0 L8 4 L0 8 z" />
				</marker>
			</defs>
			{#each edges as edge (edge.id)}
				{@const from = nodeLookup.get(edge.fromKey)}
				{@const to = nodeLookup.get(edge.toKey)}
				{#if from && to}
					{@const target = center(to)}
					{@const start = anchor(from, target)}
					{@const end = anchor(to, center(from))}
					{@const dashed = edgeKindOf(graph, edge.kindSlug)?.style === 'dashed'}
					{@const highlighted =
						(!dashed && pathSet.size > 0 && pathSet.has(edge.fromKey) && pathSet.has(edge.toKey)) ||
						(selectedKey !== null && (edge.fromKey === selectedKey || edge.toKey === selectedKey))}
					<g class="edge" class:highlighted>
						<!-- svelte-ignore a11y_no_static_element_interactions -->
						<line
							x1={start.x}
							y1={start.y}
							x2={end.x}
							y2={end.y}
							class="line"
							stroke-dasharray={dashed ? '5 5' : undefined}
							marker-end={highlighted ? 'url(#arrow-accent)' : 'url(#arrow)'}
						/>
						<!-- svelte-ignore a11y_no_static_element_interactions -->
						<line
							class="edge-hit"
							x1={start.x}
							y1={start.y}
							x2={end.x}
							y2={end.y}
							onpointerdown={() => (pickedEdge = pickedEdge === edge.id ? null : edge.id)}
							onpointerenter={() => (hovered = edge.id)}
							onpointerleave={() => {
								if (hovered === edge.id) hovered = null;
							}}
						/>
						{#if hovered === edge.id || pickedEdge === edge.id}
							<text
								x={(start.x + end.x) / 2}
								y={(start.y + end.y) / 2 - 6}
								text-anchor="middle"
								class="label"
							>
								{edgeKindOf(graph, edge.kindSlug)?.label ?? edge.kindSlug}
							</text>
						{/if}
					</g>
				{/if}
			{/each}
		</svg>

		{#each visibleCards as node (node.key)}
			{@const at = point(node)}
			{@const size = sizeOf(node)}
			{@const state = stateToneOf(graph, node)}
			<button
				type="button"
				class="node"
				data-state={state}
				data-kind={node.kindSlug}
				class:selected={selectedKey === node.key}
				class:source={linkSource === node.key}
				class:on-path={pathSet.has(node.key)}
				class:dragging={drag !== null && drag.keys.has(node.key) && drag.moved}
				data-node-key={node.key}
				style:transform={`translate(${at.x}px, ${at.y}px)`}
				style:width={`${size.width}px`}
				style:min-height={`${size.height}px`}
				aria-label={`${node.title}, ${kindLabel(graph, node.kindSlug)}, ${statusLabel(graph, node)}`}
				aria-pressed={selectedKey === node.key}
				onpointerdown={(event) => cardDown(event, node)}
				onpointermove={nodeMove}
				onpointerup={(event) => nodeUp(event, node.key)}
				onpointercancel={() => {
					drag = null;
				}}
				onclick={() => {
					if (!suppressClick) onselect(node.key);
					suppressClick = false;
				}}
				title={`${node.title} (${kindLabel(graph, node.kindSlug)})`}
				ondblclick={() => onopen(node.key)}
				onkeydown={(event) => {
					if (event.key === 'Enter') {
						event.preventDefault();
						onopen(node.key);
					}
				}}
			>
				<span class="title">{node.title}</span>
				<span class="meta">
					<span class="status">
						<span class="state-dot"></span>
						<span>{statusLabel(graph, node)}</span>
					</span>
					<span class="kind-mark" title={kindLabel(graph, node.kindSlug)}>
						<KindIcon name={kindIconMap.get(node.kindSlug) ?? ''} size={13} />
					</span>
				</span>
			</button>
		{/each}

		{#if loose.length > 0}
			<div
				class="unlinked"
				style:transform={`translate(${Math.min(...loose.map((key) => positions[key]?.x ?? 0))}px, ${Math.min(...loose.map((key) => positions[key]?.y ?? 0)) - 28}px)`}
			>
				Unlinked {loose.length}
			</div>
		{/if}
	</div>
</div>
<div class="controls">
	{#if layoutControls}{@render layoutControls()}{/if}
	<div class="zoom">
		<Button label="Zoom out" disabled={scale <= MIN_SCALE} onclick={() => zoom(1 / 1.2)}>−</Button>
		<span class="scale">{Math.round(scale * 100)}%</span>
		<Button label="Zoom in" disabled={scale >= MAX_SCALE} onclick={() => zoom(1.2)}>+</Button>
		<Button onclick={fit} shortcut="mod+0">Fit</Button>
	</div>
</div>

<style>
	.plane {
		position: relative;
		width: 100%;
		flex: 1;
		min-height: 0;
		overflow: hidden;
		background: var(--color-bg);
		touch-action: none;
		cursor: grab;
	}

	.plane:active {
		cursor: grabbing;
	}

	.plane.linking {
		cursor: crosshair;
	}

	.world {
		position: absolute;
		inset: 0;
		transform-origin: 0 0;
	}

	.edges {
		position: absolute;
		overflow: visible;
		pointer-events: none;
	}

	.edge {
		pointer-events: none;
	}

	.edge :global(line) {
		pointer-events: stroke;
		cursor: help;
	}

	.edge-hit {
		stroke: transparent;
		stroke-width: var(--space-3);
	}
	.line {
		stroke: color-mix(in srgb, var(--color-fg-muted) 46%, transparent);
		stroke-width: 1;
	}

	.highlighted .line {
		stroke: var(--color-accent);
		stroke-width: 2;
	}

	.arrow {
		fill: color-mix(in srgb, var(--color-fg-muted) 56%, transparent);
	}

	.arrow-accent {
		fill: var(--color-accent);
	}

	.edge:not(.highlighted) {
		opacity: 1;
	}

	.edge.highlighted {
		opacity: 1;
	}

	.label {
		fill: var(--color-fg);
		font-size: var(--text-xs);
		paint-order: stroke;
		stroke: var(--color-bg);
		stroke-width: var(--space-1);
		stroke-linejoin: round;
	}

	[data-state='done'] {
		--state-color: var(--color-success);
		--card-mix: 22%;
		--pane-mix: 14%;
		--pane-header-mix: 26%;
	}

	[data-state='active'] {
		--state-color: var(--color-series-1);
		--card-mix: 24%;
		--pane-mix: 15%;
		--pane-header-mix: 28%;
	}

	[data-state='warning'] {
		--state-color: var(--color-warning);
		--card-mix: 22%;
		--pane-mix: 14%;
		--pane-header-mix: 26%;
	}

	[data-state='danger'] {
		--state-color: var(--color-error);
		--card-mix: 22%;
		--pane-mix: 14%;
		--pane-header-mix: 26%;
	}

	[data-state='proposed'] {
		--state-color: var(--color-series-4);
		--card-mix: 22%;
		--pane-mix: 14%;
		--pane-header-mix: 26%;
	}

	[data-state='planned'] {
		--state-color: var(--color-series-8);
		--card-mix: 12%;
		--pane-mix: 7%;
		--pane-header-mix: 15%;
	}

	[data-state='todo'] {
		--state-color: var(--color-series-7);
		--card-mix: 18%;
		--pane-mix: 10%;
		--pane-header-mix: 18%;
	}

	[data-state='muted'] {
		--state-color: var(--color-series-8);
		--card-mix: 12%;
		--pane-mix: 7%;
		--pane-header-mix: 15%;
	}

	[data-kind='phase'] {
		--kind-color: var(--color-accent);
	}

	[data-kind='decision'] {
		--kind-color: var(--color-series-4);
	}

	[data-kind='task'] {
		--kind-color: var(--color-series-1);
	}

	[data-kind='milestone'] {
		--kind-color: var(--color-series-2);
	}

	[data-kind='release'] {
		--kind-color: var(--color-series-3);
	}

	[data-kind='note'] {
		--kind-color: var(--color-series-5);
	}

	[data-kind='spike'] {
		--kind-color: var(--color-series-6);
	}

	[data-kind='gate'] {
		--kind-color: var(--color-warning);
	}

	.pane {
		position: absolute;
		top: 0;
		left: 0;
		box-sizing: border-box;
		pointer-events: none;
		border: var(--line) solid color-mix(in srgb, var(--state-color) 52%, var(--color-border));
		border-radius: var(--radius-l);
		background: color-mix(in srgb, var(--state-color) var(--pane-mix), var(--color-bg));
	}

	.pane[data-state='planned'],
	.pane[data-state='muted'] {
		border-style: dashed;
	}

	.pane.selected {
		border-color: var(--color-accent);
		outline: var(--focus-width) solid var(--color-accent);
		outline-offset: var(--line);
	}

	.pane.source {
		border-style: dashed;
		border-color: var(--color-accent);
	}

	.pane.dragging {
		border-color: var(--color-accent);
	}

	.pane.on-path {
		border-color: var(--color-accent);
	}

	.pane-header {
		pointer-events: auto;
		display: flex;
		align-items: center;
		gap: var(--space-2);
		width: 100%;
		height: calc(var(--space-6) + var(--space-1));
		padding: 0 var(--space-3);
		border: 0;
		border-bottom: var(--line) solid color-mix(in srgb, var(--state-color) 38%, var(--color-border));
		border-radius: var(--radius-l) var(--radius-l) 0 0;
		background: color-mix(in srgb, var(--state-color) var(--pane-header-mix), var(--color-surface));
		color: var(--color-fg);
		text-align: left;
		cursor: grab;
		user-select: none;
	}

	.pane-header:hover {
		background: color-mix(
			in srgb,
			var(--state-color) calc(var(--pane-header-mix) + 6%),
			var(--color-surface)
		);
	}

	.pane-header:active {
		cursor: grabbing;
	}

	.pane-title {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		font-size: var(--text-xs);
		font-weight: var(--weight-strong);
		line-height: var(--leading-tight);
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.pane-status {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
		flex: none;
		color: var(--color-fg-muted);
		font-size: var(--text-xs);
		line-height: var(--leading-tight);
		white-space: nowrap;
	}

	.node {
		position: absolute;
		top: 0;
		left: 0;
		box-sizing: border-box;
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		justify-content: space-between;
		gap: var(--space-1);
		padding: var(--space-2) var(--space-3);
		border: var(--line) solid color-mix(in srgb, var(--state-color) 54%, var(--color-border));
		border-radius: var(--radius-m);
		background: color-mix(in srgb, var(--state-color) var(--card-mix), var(--color-surface));
		color: var(--color-fg);
		text-align: left;
		cursor: default;
		user-select: none;
	}

	.node:hover {
		border-color: color-mix(in srgb, var(--state-color) 75%, var(--color-fg-muted));
		background: color-mix(
			in srgb,
			var(--state-color) calc(var(--card-mix) + 6%),
			var(--color-surface)
		);
	}

	.node.selected {
		border-color: var(--color-accent);
		outline: var(--focus-width) solid var(--color-accent);
		outline-offset: var(--line);
	}

	.node.source {
		border-style: dashed;
		border-color: var(--color-accent);
	}

	.node.dragging {
		z-index: 2;
		border-color: var(--color-accent);
	}

	.node.on-path {
		border-color: var(--color-accent);
	}

	.title {
		width: 100%;
		font-size: var(--text-sm);
		font-weight: var(--weight-strong);
		line-height: var(--leading-tight);
		overflow-wrap: anywhere;
	}

	.meta {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
		width: 100%;
		margin-top: auto;
	}

	.status {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
		min-width: 0;
		color: var(--color-fg-muted);
		font-size: var(--text-xs);
		line-height: var(--leading-tight);
		white-space: nowrap;
	}

	.state-dot {
		display: inline-block;
		width: var(--space-2);
		height: var(--space-2);
		border-radius: var(--radius-pill);
		background: var(--state-color);
		flex: none;
	}

	.kind-mark {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		flex: none;
		color: var(--kind-color, var(--color-fg-muted));
	}

	.unlinked {
		position: absolute;
		color: var(--color-fg-muted);
		font-size: var(--text-xs);
		white-space: nowrap;
	}

	.controls,
	.zoom {
		display: flex;
		align-items: center;
		gap: var(--space-2);
	}
	.controls {
		padding: var(--space-2) var(--space-6);
		border-top: var(--line) solid var(--color-rule);
		background: var(--color-surface);
	}
	.controls :global(.field) {
		flex: none;
	}
	.controls :global(select) {
		width: auto;
	}
	.zoom {
		margin-left: auto;
	}

	.scale {
		min-width: calc(var(--space-8) + var(--space-2));
		color: var(--color-fg-muted);
		font-size: var(--text-xs);
		text-align: center;
		font-variant-numeric: tabular-nums;
	}
</style>
