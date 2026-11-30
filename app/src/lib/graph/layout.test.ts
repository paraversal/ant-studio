import { describe, expect, it } from 'vitest';
import type { EdgeDto, EdgeKindDto, KindDto, NodeDto, StatusDto } from '#lib/ipc/bindings';
import {
	layoutGraph,
	MAX_NODE_WIDTH,
	MIN_NODE_WIDTH,
	NODE_HEIGHT,
	NODE_WIDTH,
	nodeSize
} from './layout';

const statuses: StatusDto[] = [
	{ id: 'todo', label: 'Todo', tone: 'neutral' },
	{ id: 'done', label: 'Done', tone: 'done' }
];

const task: KindDto = {
	id: 1,
	slug: 'task',
	label: 'Task',
	icon: 'list-checks',
	statuses,
	defaultStatus: 'todo',
	position: 0
};

const release: KindDto = {
	id: 2,
	slug: 'release',
	label: 'Release',
	icon: 'package',
	statuses,
	defaultStatus: 'todo',
	position: 1
};

const solid: EdgeKindDto = {
	id: 1,
	slug: 'blocks',
	label: 'blocks',
	inverseLabel: 'blocked by',
	style: 'solid',
	position: 0
};

const dashed: EdgeKindDto = {
	id: 2,
	slug: 'relates-to',
	label: 'relates to',
	inverseLabel: 'relates to',
	style: 'dashed',
	position: 1
};

function node(
	key: string,
	kindSlug = 'task',
	x: number | null = null,
	y: number | null = null
): NodeDto {
	return {
		id: 0,
		key,
		kindId: kindSlug === 'release' ? 2 : 1,
		kindSlug,
		title: key,
		body: '',
		status: 'todo',
		x,
		y,
		updatedAt: 0
	};
}

function edge(fromKey: string, toKey: string, kindSlug = 'blocks', id = 1): EdgeDto {
	return { id, kindId: 1, kindSlug, fromKey, toKey, note: '' };
}

function layout(nodes: NodeDto[], edges: EdgeDto[], focus: string | null = null) {
	return layoutGraph(
		{
			nodes,
			edges,
			kinds: [task, release],
			edgeKinds: [solid, dashed, { ...solid, slug: 'depends-on' }],
			free: false,
			useManual: false
		},
		focus
	);
}

describe('dependency cascade', () => {
	it('moves every hard edge down and right', () => {
		const result = layout(
			[node('a'), node('b'), node('c')],
			[edge('a', 'b', 'blocks', 1), edge('b', 'c', 'blocks', 2)]
		);
		const a = result.positions.a;
		const b = result.positions.b;
		const c = result.positions.c;
		expect(a && b && c).toBeTruthy();
		expect(a!.x).toBeLessThan(b!.x);
		expect(b!.x).toBeLessThan(c!.x);
		expect(a!.y).toBeLessThan(b!.y);
		expect(b!.y).toBeLessThan(c!.y);
	});

	it('puts the release below and right of its prerequisites', () => {
		const result = layout(
			[node('build'), node('gate'), node('v2', 'release')],
			[edge('build', 'v2', 'blocks', 1), edge('gate', 'v2', 'blocks', 2)]
		);
		const v2 = result.positions.v2;
		for (const key of ['build', 'gate']) {
			const point = result.positions[key];
			expect(point!.x).toBeLessThan(v2!.x);
			expect(point!.y).toBeLessThan(v2!.y);
		}
	});

	it('ranks the dependency before the dependent and traces both edge conventions', () => {
		const result = layout(
			[node('build'), node('gate'), node('v2', 'release')],
			[edge('v2', 'gate', 'depends-on'), edge('build', 'gate', 'blocks', 2)],
			'v2'
		);
		expect(result.positions.v2!.x).toBeGreaterThan(result.positions.gate!.x);
		expect(result.path.sort()).toEqual(['build', 'gate']);
		expect(result.direct).toEqual(['gate']);
	});

	it('collapses a hard cycle without hanging', () => {
		const result = layout(
			[node('a'), node('b'), node('c')],
			[edge('a', 'b', 'blocks', 1), edge('b', 'a', 'blocks', 2), edge('b', 'c', 'blocks', 3)]
		);
		expect(Object.keys(result.positions).sort()).toEqual(['a', 'b', 'c']);
		expect(result.positions.a!.y).toBeLessThan(result.positions.c!.y);
	});

	it('keeps a soft-only pair out of the hard cascade but linked', () => {
		const result = layout([node('a'), node('b')], [edge('a', 'b', 'relates-to')]);
		expect(result.unlinked).toEqual([]);
		expect(result.positions.a!.x).toBe(result.positions.b!.x);
		expect(result.positions.a!.y).not.toBe(result.positions.b!.y);
	});

	it('places a node with no edges in the unlinked area', () => {
		const result = layout([node('a'), node('b'), node('lonely')], [edge('a', 'b')]);
		expect(result.unlinked).toEqual(['lonely']);
		expect(result.positions.lonely!.y).toBeGreaterThanOrEqual(result.unlinkedY);
	});

	it('does not stack a new unlinked node over a stored one', () => {
		const stored = node('a', 'task', 0, 72);
		const fresh = node('b');
		const result = layoutGraph(
			{ nodes: [fresh, stored], edges: [], kinds: [task], edgeKinds: [solid], free: true },
			null
		);
		expect(result.unlinked.sort()).toEqual(['a', 'b']);
		expect(result.positions.a).toEqual({ x: 0, y: 72 });
		expect(result.positions.b).not.toEqual(result.positions.a);
	});

	it('uses stored positions unless tidy asks for the cascade', () => {
		const manual = node('a', 'task', 900, 700);
		const nodes = [manual, node('b')];
		const edges = [edge('a', 'b')];
		const normal = layoutGraph(
			{ nodes, edges, kinds: [task], edgeKinds: [solid], free: true },
			null
		);
		const tidy = layoutGraph(
			{
				nodes,
				edges,
				kinds: [task],
				edgeKinds: [solid],
				free: true,
				useManual: false
			},
			null
		);
		expect(normal.positions.a).toEqual({ x: 900, y: 700 });
		expect(tidy.positions.a).toEqual({ x: 0, y: 0 });
		expect(normal.width).toBeGreaterThanOrEqual(900 + normal.sizes.a!.width);
		expect(normal.height).toBeGreaterThanOrEqual(700 + normal.sizes.a!.height);
	});

	it.each([30, 200])('places %i mixed linked and unlinked nodes without overlap', (count) => {
		const nodes = Array.from({ length: count }, (_, i) =>
			node(`n${i}`, i === 0 ? 'release' : 'task')
		);
		const edges = nodes
			.slice(1, -4)
			.map((entry, i) =>
				edge(entry.key, `n${Math.floor(i / 2)}`, i % 3 ? 'blocks' : 'relates-to', i + 1)
			);
		const result = layout(nodes, edges, 'n0');
		const entries = Object.entries(result.positions);
		expect(entries).toHaveLength(count);
		expect(
			entries.every(([kA, a], i) => {
				const sA = result.sizes[kA] ?? { width: NODE_WIDTH, height: NODE_HEIGHT };
				return entries.slice(i + 1).every(([kB, b]) => {
					const sB = result.sizes[kB] ?? { width: NODE_WIDTH, height: NODE_HEIGHT };
					return (
						a.x + sA.width <= b.x ||
						b.x + sB.width <= a.x ||
						a.y + sA.height <= b.y ||
						b.y + sB.height <= a.y
					);
				});
			})
		).toBe(true);
	});

	it('traces the hard ancestors of the focused release', () => {
		const result = layout(
			[node('a'), node('b'), node('c'), node('v2', 'release')],
			[edge('a', 'b', 'blocks', 1), edge('b', 'v2', 'blocks', 2), edge('c', 'v2', 'relates-to', 3)],
			'v2'
		);
		expect(result.path.sort()).toEqual(['a', 'b']);
	});

	it('pulls late-feeding roots next to their targets instead of stranding them at x=0', () => {
		const result = layout(
			[node('a'), node('b'), node('c'), node('late-decision'), node('v2', 'release')],
			[
				edge('a', 'b', 'blocks', 1),
				edge('b', 'c', 'blocks', 2),
				edge('c', 'v2', 'blocks', 3),
				edge('late-decision', 'c', 'blocks', 4)
			],
			'v2'
		);
		expect(result.positions['late-decision']!.x).toBe(result.positions.b!.x);
		expect(result.positions['late-decision']!.x).toBeGreaterThan(result.positions.a!.x);
	});

	it('places a soft-only node in the column of its hard-cascade neighbor without overlap', () => {
		const result = layout(
			[node('a'), node('b'), node('validator')],
			[edge('a', 'b', 'blocks', 1), edge('validator', 'b', 'relates-to', 2)]
		);
		expect(result.positions.validator!.x).toBe(result.positions.b!.x);
		expect(Math.abs(result.positions.validator!.y - result.positions.b!.y)).toBeGreaterThanOrEqual(
			result.sizes.b!.height
		);
	});

	it('sizes short titles narrower and wraps longer titles taller without truncation', () => {
		const shortSize = nodeSize({ title: '5-6 PDF', status: 'todo' }, 'Todo');
		const longSize = nodeSize(
			{
				title: '7a-1 Trial folder, spec excerpt, skeleton, hidden tests',
				status: 'done'
			},
			'Done'
		);
		expect(shortSize.width).toBeGreaterThanOrEqual(MIN_NODE_WIDTH);
		expect(shortSize.width).toBeLessThan(MAX_NODE_WIDTH);
		expect(longSize.width).toBeGreaterThan(shortSize.width);
		expect(longSize.height).toBeGreaterThan(shortSize.height);
	});

	it('encompasses phase children in non-overlapping phase panes while preserving cross-phase flow', () => {
		const phase: KindDto = {
			id: 3,
			slug: 'phase',
			label: 'Phase',
			icon: 'layers',
			statuses,
			defaultStatus: 'todo',
			position: 2
		};
		const contains: EdgeKindDto = { ...solid, slug: 'contains', label: 'contains' };
		const p0 = node('p0', 'phase');
		const p1 = node('p1', 'phase');
		const t0 = node('t0');
		const t1 = node('t1');
		const t2 = node('t2');
		const t3 = node('t3');
		const result = layoutGraph(
			{
				nodes: [p0, p1, t0, t1, t2, t3],
				edges: [
					edge('p0', 't0', 'contains', 1),
					edge('p0', 't1', 'contains', 2),
					edge('p1', 't2', 'contains', 3),
					edge('p1', 't3', 'contains', 4),
					edge('t0', 't1', 'blocks', 5),
					edge('t1', 't2', 'blocks', 6),
					edge('t2', 't3', 'blocks', 7)
				],
				kinds: [task, release, phase],
				edgeKinds: [solid, dashed, contains],
				free: false,
				useManual: false
			},
			null
		);

		const pane0 = result.panes.p0!;
		const pane1 = result.panes.p1!;
		expect(pane0).toBeTruthy();
		expect(pane1).toBeTruthy();
		// Cross-phase flow places phase 1 cleanly to the right of phase 0 with zero overlap.
		expect(pane0.x + pane0.width).toBeLessThan(pane1.x);
		// Intra-phase flow stacks children downward cleanly inside each pane.
		expect(result.positions.t0!.y).toBeLessThan(result.positions.t1!.y);
		expect(result.positions.t2!.y).toBeLessThan(result.positions.t3!.y);
		for (const key of ['t0', 't1']) {
			const pt = result.positions[key]!;
			const sz = result.sizes[key]!;
			expect(pt.x).toBeGreaterThanOrEqual(pane0.x);
			expect(pt.y).toBeGreaterThan(pane0.y);
			expect(pt.x + sz.width).toBeLessThanOrEqual(pane0.x + pane0.width);
			expect(pt.y + sz.height).toBeLessThanOrEqual(pane0.y + pane0.height);
		}
	});

	it('keeps phases without contains children as standalone cards rather than empty panes', () => {
		const phase: KindDto = {
			id: 3,
			slug: 'phase',
			label: 'Phase',
			icon: 'layers',
			statuses,
			defaultStatus: 'todo',
			position: 2
		};
		const result = layoutGraph(
			{
				nodes: [node('empty-phase', 'phase')],
				edges: [],
				kinds: [task, phase],
				edgeKinds: [solid],
				free: false,
				useManual: false
			},
			null
		);
		expect(result.panes['empty-phase']).toBeUndefined();
		expect(result.unlinked).toEqual(['empty-phase']);
	});

	it('separates disconnected hard components into distinct vertical bands', () => {
		const result = layout(
			[node('a1'), node('a2'), node('a3'), node('b1'), node('b2')],
			[edge('a1', 'a2', 'blocks', 1), edge('a2', 'a3', 'blocks', 2), edge('b1', 'b2', 'blocks', 3)]
		);
		const bandABottom = Math.max(
			result.positions.a1!.y + result.sizes.a1!.height,
			result.positions.a2!.y + result.sizes.a2!.height,
			result.positions.a3!.y + result.sizes.a3!.height
		);
		const bandBTop = Math.min(result.positions.b1!.y, result.positions.b2!.y);
		expect(bandBTop).toBeGreaterThan(bandABottom);
	});

	it('untangles crossed two-layer edges via barycenter sweeps', () => {
		// Create two independent parallel chains in one component via a shared sink:
		// x1 -> y2 -> z, x2 -> y1 -> z
		const result = layout(
			[node('x1'), node('x2'), node('y1'), node('y2'), node('z', 'release')],
			[
				edge('x1', 'y2', 'blocks', 1),
				edge('x2', 'y1', 'blocks', 2),
				edge('y1', 'z', 'blocks', 3),
				edge('y2', 'z', 'blocks', 4)
			],
			'z'
		);
		const xOrder = result.positions.x1!.y < result.positions.x2!.y;
		const yOrder = result.positions.y2!.y < result.positions.y1!.y;
		expect(xOrder).toBe(yOrder);
	});

	it('places a soft-only node adjacent to its neighbor rather than at the column bottom', () => {
		// Col 1 has a tall stack (t0 above t1 above t2) where t0 is at the top.
		// A soft node attached to t0 should sit near t0, not below t2.
		const result = layout(
			[node('root'), node('t0'), node('t1'), node('t2'), node('v2', 'release'), node('note')],
			[
				edge('root', 't0', 'blocks', 1),
				edge('root', 't1', 'blocks', 2),
				edge('root', 't2', 'blocks', 3),
				edge('t0', 'v2', 'blocks', 4),
				edge('t1', 'v2', 'blocks', 5),
				edge('t2', 'v2', 'blocks', 6),
				edge('note', 't0', 'relates-to', 7)
			],
			'v2'
		);
		expect(result.positions.note!.x).toBe(result.positions.t0!.x);
		expect(result.positions.note!.y).toBeLessThan(result.positions.t2!.y);
	});

	it('centers narrow children inside a wider phase pane header', () => {
		const phase: KindDto = {
			id: 3,
			slug: 'phase',
			label: 'Phase',
			icon: 'layers',
			statuses,
			defaultStatus: 'todo',
			position: 2
		};
		const contains: EdgeKindDto = { ...solid, slug: 'contains', label: 'contains' };
		const p = { ...node('p', 'phase'), title: 'Long Phase Title Here' };
		const c = { ...node('c'), title: 'Hi' };
		const result = layoutGraph(
			{
				nodes: [p, c],
				edges: [edge('p', 'c', 'contains', 1)],
				kinds: [task, phase],
				edgeKinds: [solid, contains],
				free: false,
				useManual: false
			},
			null
		);
		const pane = result.panes.p!;
		const childX = result.positions.c!.x;
		const leftGap = childX - pane.x;
		const rightGap = pane.x + pane.width - (childX + result.sizes.c!.width);
		expect(Math.abs(leftGap - rightGap)).toBeLessThanOrEqual(1);
	});

	it('uses uniform row heights in the unlinked grid when row 0 contains a tall card', () => {
		const tall = {
			...node('u0'),
			title: 'A very long unlinked node title that wraps across multiple lines in the card'
		};
		const shorts = ['u1', 'u2', 'u3', 'u4'].map((k) => node(k));
		const result = layout([tall, ...shorts], []);
		const row0Bottom = result.positions.u0!.y + result.sizes.u0!.height;
		expect(result.positions.u3!.y).toBeGreaterThan(row0Bottom);
		expect(result.positions.u4!.y).toBe(result.positions.u3!.y);
	});
});
