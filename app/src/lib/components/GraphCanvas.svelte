<script lang="ts">
	import { onMount, tick, type Snippet } from 'svelte';
	import Button from './Button.svelte';
	import Dot from './Dot.svelte';
	import KindIcon from './KindIcon.svelte';
	import type { GraphDto, NodeDto } from '#lib/ipc/bindings';
	import type { Positions } from '#lib/graph/layout';
	import { NODE_HEIGHT, NODE_WIDTH, bounds } from '#lib/graph/layout';
	import { edgeKindOf, kindLabel, statusLabel, toneDotClass, toneOf } from '#lib/graph/model';

	let {
		graph,
		positions,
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
		layoutControls
	}: {
		graph: GraphDto;
		positions: Positions;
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
	} = $props();

	let container: HTMLDivElement;
	let scale = $state(1);
	let offset = $state({ x: 0, y: 0 });
	let pan = $state<{ id: number; x: number; y: number; ox: number; oy: number } | null>(null);
	let drag = $state<{
		key: string;
		id: number;
		x: number;
		y: number;
		bx: number;
		by: number;
		moved: boolean;
	} | null>(null);
	let suppressClick = false;
	let pickedEdge = $state<number | null>(null);
	let hovered = $state<number | null>(null);

	const shown = $derived(graph.nodes.filter((node) => visible.has(node.key)));
	const shownKeys = $derived(new Set(shown.map((node) => node.key)));
	const pathSet = $derived(new Set(pathKeys));
	const edges = $derived(
		graph.edges.filter((edge) => shownKeys.has(edge.fromKey) && shownKeys.has(edge.toKey))
	);
	const loose = $derived(unlinked.filter((key) => visible.has(key)));

	function point(node: NodeDto): { x: number; y: number } {
		if (drag?.key === node.key) return { x: drag.x, y: drag.y };
		return positions[node.key] ?? { x: 0, y: 0 };
	}

	function center(node: NodeDto): { x: number; y: number } {
		const at = point(node);
		return { x: at.x + NODE_WIDTH / 2, y: at.y + NODE_HEIGHT / 2 };
	}

	function anchor(node: NodeDto, toward: { x: number; y: number }): { x: number; y: number } {
		const at = center(node);
		const dx = toward.x - at.x;
		const dy = toward.y - at.y;
		const length = Math.hypot(dx, dy) || 1;
		const ux = dx / length;
		const uy = dy / length;
		const halfW = NODE_WIDTH / 2 + 2;
		const halfH = NODE_HEIGHT / 2 + 2;
		const t = Math.min(
			Math.abs(ux) < 0.0001 ? Infinity : halfW / Math.abs(ux),
			Math.abs(uy) < 0.0001 ? Infinity : halfH / Math.abs(uy)
		);
		return { x: at.x + ux * t, y: at.y + uy * t };
	}

	function fit(): void {
		if (!container) return;
		const visiblePositions: Positions = {};
		for (const node of shown) {
			const at = positions[node.key];
			if (at) visiblePositions[node.key] = at;
		}
		const box = bounds(visiblePositions);
		const width = Math.max(1, container.clientWidth - 96);
		const height = Math.max(1, container.clientHeight - 96);
		const next = Math.min(
			1.4,
			Math.max(0.25, Math.min(width / Math.max(1, box.width), height / Math.max(1, box.height)))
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
		const next = Math.min(2, Math.max(0.25, scale * factor));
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

	function nodeDown(event: PointerEvent, node: NodeDto): void {
		if (event.button !== 0) return;
		event.stopPropagation();
		suppressClick = false;
		const at = point(node);
		drag = {
			key: node.key,
			id: event.pointerId,
			x: at.x,
			y: at.y,
			bx: event.clientX,
			by: event.clientY,
			moved: false
		};
		(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
	}

	function nodeMove(event: PointerEvent): void {
		if (!drag || drag.id !== event.pointerId) return;
		const dx = event.clientX - drag.bx;
		const dy = event.clientY - drag.by;
		if (!drag.moved && Math.hypot(dx, dy) < 4) return;
		drag = {
			...drag,
			moved: true,
			x: drag.x + dx / scale,
			y: drag.y + dy / scale,
			bx: event.clientX,
			by: event.clientY
		};
	}

	function nodeUp(event: PointerEvent, node: NodeDto): void {
		if (!drag || drag.id !== event.pointerId) return;
		const finished = drag;
		drag = null;
		if (finished.moved) {
			suppressClick = true;
			onmove(node.key, Math.round(finished.x), Math.round(finished.y));
		}
	}

	function wheel(node: HTMLElement): { destroy: () => void } {
		const handler = (event: WheelEvent): void => {
			event.preventDefault();
			if (event.ctrlKey || event.metaKey) {
				const next = Math.min(2, Math.max(0.25, scale * Math.exp(-event.deltaY * 0.01)));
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
				{@const from = graph.nodes.find((node) => node.key === edge.fromKey)}
				{@const to = graph.nodes.find((node) => node.key === edge.toKey)}
				{#if from && to}
					{@const target = center(to)}
					{@const start = anchor(from, target)}
					{@const end = anchor(to, center(from))}
					{@const dashed = edgeKindOf(graph, edge.kindSlug)?.style === 'dashed'}
					{@const highlighted =
						!dashed && pathSet.size > 0 && pathSet.has(edge.fromKey) && pathSet.has(edge.toKey)}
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

		{#each graph.nodes as node (node.key)}
			{#if visible.has(node.key)}
				{@const at = point(node)}
				{@const tone = toneOf(graph, node)}
				<button
					type="button"
					class="node"
					class:selected={selectedKey === node.key}
					class:source={linkSource === node.key}
					class:on-path={pathSet.has(node.key)}
					class:dragging={drag !== null && drag.key === node.key && drag.moved}
					data-node-key={node.key}
					style:transform={`translate(${at.x}px, ${at.y}px)`}
					style:width={`${NODE_WIDTH}px`}
					style:height={`${NODE_HEIGHT}px`}
					aria-label={`${node.title}, ${kindLabel(graph, node.kindSlug)}, ${statusLabel(graph, node)}`}
					aria-pressed={selectedKey === node.key}
					onpointerdown={(event) => nodeDown(event, node)}
					onpointermove={nodeMove}
					onpointerup={(event) => nodeUp(event, node)}
					onpointercancel={() => {
						drag = null;
					}}
					onclick={() => {
						if (!suppressClick) onselect(node.key);
						suppressClick = false;
					}}
					title={node.title}
					ondblclick={() => onopen(node.key)}
					onkeydown={(event) => {
						if (event.key === 'Enter') {
							event.preventDefault();
							onopen(node.key);
						}
					}}
				>
					<span class="kind">
						<KindIcon name={graph.kinds.find((kind) => kind.slug === node.kindSlug)?.icon ?? ''} />
						<span>{kindLabel(graph, node.kindSlug)}</span>
					</span>
					<span class="title">{node.title}</span>
					<span class="status">
						<Dot tone={toneDotClass(tone)} />
						<span>{statusLabel(graph, node)}</span>
					</span>
				</button>
			{/if}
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
		<Button label="Zoom out" disabled={scale <= 0.25} onclick={() => zoom(1 / 1.2)}>−</Button>
		<span class="scale">{Math.round(scale * 100)}%</span>
		<Button label="Zoom in" disabled={scale >= 2} onclick={() => zoom(1.2)}>+</Button>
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
		stroke: var(--color-border);
		stroke-width: 1;
	}

	.highlighted .line {
		stroke: var(--color-accent);
		stroke-width: 2;
	}

	.arrow {
		fill: var(--color-border);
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

	.node {
		position: absolute;
		top: 0;
		left: 0;
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--space-1);
		padding: var(--space-2) var(--space-3);
		border: var(--line) solid var(--color-border);
		border-radius: var(--radius-l);
		background: var(--color-surface);
		color: var(--color-fg);
		text-align: left;
		cursor: default;
		user-select: none;
		overflow: hidden;
	}

	.node:hover {
		border-color: var(--color-fg-muted);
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

	.kind,
	.status {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
		max-width: 100%;
		color: var(--color-fg-muted);
		font-size: var(--text-xs);
		line-height: var(--leading-tight);
	}

	.title {
		width: 100%;
		overflow: hidden;
		font-size: var(--text-md);
		font-weight: var(--weight-strong);
		line-height: var(--leading-tight);
		text-overflow: ellipsis;
		white-space: nowrap;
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
