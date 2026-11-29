import { describe, expect, it } from 'vitest';
import type { EdgeDto, EdgeKindDto, KindDto, NodeDto, StatusDto } from '#lib/ipc/bindings';
import { layoutGraph, NODE_HEIGHT, NODE_WIDTH } from './layout';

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
		expect(normal.width).toBeGreaterThanOrEqual(900 + NODE_WIDTH);
		expect(normal.height).toBeGreaterThanOrEqual(700 + NODE_HEIGHT);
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
		const points = Object.values(layout(nodes, edges, 'n0').positions);
		expect(points).toHaveLength(count);
		expect(
			points.every((a, i) =>
				points
					.slice(i + 1)
					.every((b) => Math.abs(a.x - b.x) >= NODE_WIDTH || Math.abs(a.y - b.y) >= NODE_HEIGHT)
			)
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
});
