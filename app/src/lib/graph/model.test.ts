import { describe, expect, it } from 'vitest';
import type { EdgeDto, EdgeKindDto, GraphDto, KindDto, NodeDto } from '#lib/ipc/bindings';
import {
	edgeCount,
	edgesForNode,
	emptyFilter,
	filterActive,
	matches,
	newDraft,
	signature,
	slugify,
	sortNodes,
	stateDotTone,
	stateToneOf,
	statusLabel,
	toneOf,
	uniqueNodeKey
} from './model';

const taskKind: KindDto = {
	id: 1,
	slug: 'task',
	label: 'Task',
	icon: 'list-checks',
	statuses: [
		{ id: 'open', label: 'Open', tone: 'neutral' },
		{ id: 'doing', label: 'Doing', tone: 'active' },
		{ id: 'blocked', label: 'Blocked', tone: 'danger' },
		{ id: 'done', label: 'Done', tone: 'done' }
	],
	defaultStatus: 'open',
	position: 0
};

const gateKind: KindDto = {
	id: 2,
	slug: 'gate',
	label: 'Approval Gate',
	icon: 'shield-check',
	statuses: [
		{ id: 'open', label: 'Needs signoff', tone: 'warning' },
		{ id: 'passed', label: 'Passed', tone: 'done' }
	],
	defaultStatus: 'open',
	position: 1
};

const blocks: EdgeKindDto = {
	id: 1,
	slug: 'blocks',
	label: 'blocks',
	inverseLabel: 'blocked by',
	style: 'solid',
	position: 0
};

function makeNode(key: string, kindSlug: string, status: string, title = key, body = ''): NodeDto {
	return {
		id: 1,
		key,
		kindId: kindSlug === 'gate' ? 2 : 1,
		kindSlug,
		title,
		body,
		status,
		x: null,
		y: null,
		updatedAt: 0
	};
}

function makeGraph(nodes: NodeDto[], edges: EdgeDto[] = []): GraphDto {
	return {
		project: {
			id: 1,
			slug: 'demo',
			name: 'Demo',
			path: null,
			description: '',
			archivedAt: null,
			createdAt: 0,
			updatedAt: 0,
			counts: { nodes: nodes.length, active: 0, attention: 0, edges: edges.length, kinds: 2 }
		},
		kinds: [taskKind, gateKind],
		edgeKinds: [blocks],
		nodes,
		edges,
		version: 1
	};
}

describe('graph model', () => {
	it('filters by search, kind, kind-scoped status, and attention', () => {
		const n1 = makeNode('t1', 'task', 'open', 'Write schema', 'SQLite tables');
		const n2 = makeNode('t2', 'task', 'blocked', 'Fix migration');
		const n3 = makeNode('g1', 'gate', 'open', 'Release signoff');
		const graph = makeGraph([n1, n2, n3]);

		expect(filterActive(emptyFilter())).toBe(false);

		const bySearch = { ...emptyFilter(), search: 'sqlite' };
		expect(filterActive(bySearch)).toBe(true);
		expect(graph.nodes.filter((n) => matches(n, bySearch, graph)).map((n) => n.key)).toEqual([
			't1'
		]);

		// Same status id ("open") under two different kinds stays distinct.
		const byStatus = { ...emptyFilter(), statuses: new Set(['gate/open']) };
		expect(graph.nodes.filter((n) => matches(n, byStatus, graph)).map((n) => n.key)).toEqual([
			'g1'
		]);

		const byAttention = { ...emptyFilter(), attention: true };
		expect(graph.nodes.filter((n) => matches(n, byAttention, graph)).map((n) => n.key)).toEqual([
			't2',
			'g1'
		]);

		const combined = {
			...emptyFilter(),
			kinds: new Set(['task']),
			attention: true
		};
		expect(graph.nodes.filter((n) => matches(n, combined, graph)).map((n) => n.key)).toEqual([
			't2'
		]);
	});

	it('sorts nodes by default, title, kind label, status position, and edge count', () => {
		const n1 = makeNode('b', 'task', 'done', 'Beta');
		const n2 = makeNode('a', 'gate', 'open', 'Alpha');
		const n3 = makeNode('c', 'task', 'open', 'Gamma');
		const edges: EdgeDto[] = [
			{ id: 1, kindId: 1, kindSlug: 'blocks', fromKey: 'c', toKey: 'a', note: '' },
			{ id: 2, kindId: 1, kindSlug: 'blocks', fromKey: 'b', toKey: 'c', note: '' }
		];
		const graph = makeGraph([n1, n2, n3], edges);

		expect(sortNodes(graph, graph.nodes, null, 'asc').map((n) => n.key)).toEqual(['b', 'c', 'a']);
		expect(sortNodes(graph, graph.nodes, 'title', 'asc').map((n) => n.key)).toEqual([
			'a',
			'b',
			'c'
		]);
		expect(sortNodes(graph, graph.nodes, 'kind', 'asc').map((n) => n.key)).toEqual(['a', 'b', 'c']);
		expect(sortNodes(graph, graph.nodes, 'status', 'asc').map((n) => n.key)).toEqual([
			'a',
			'c',
			'b'
		]);
		expect(sortNodes(graph, graph.nodes, 'edges', 'desc').map((n) => n.key)).toEqual([
			'c',
			'b',
			'a'
		]);
	});

	it('derives slugs, unique node keys, tones, labels, edges, and draft signatures', () => {
		expect(slugify('  123 Hello World!  ')).toBe('n-123-hello-world');
		expect(slugify('---', 'fallback')).toBe('fallback');
		expect(uniqueNodeKey('Task One', new Set(['task-one', 'task-one-2']))).toBe('task-one-3');

		const n1 = makeNode('g1', 'gate', 'open', 'Gate');
		const n2 = makeNode('t1', 'task', 'unknown-status', 'Task');
		const edges: EdgeDto[] = [
			{ id: 1, kindId: 1, kindSlug: 'blocks', fromKey: 't1', toKey: 'g1', note: '' }
		];
		const graph = makeGraph([n1, n2], edges);

		expect(toneOf(graph, n1)).toBe('warning');
		expect(statusLabel(graph, n1)).toBe('Needs signoff');
		expect(toneOf(graph, n2)).toBe('neutral');
		expect(statusLabel(graph, n2)).toBe('unknown-status');
		expect(edgeCount(graph, 't1')).toBe(1);
		expect(edgesForNode(graph, 'g1').incoming).toHaveLength(1);

		const draft = newDraft(graph, graph.nodes, 'New Task');
		expect(draft.kind).toBe('task');
		expect(draft.status).toBe('open');
		const before = signature(draft);
		draft.body = 'Edited';
		expect(signature(draft)).not.toBe(before);
	});

	it('maps activity states consistently for card tinting and status dots', () => {
		const extraKind: KindDto = {
			id: 3,
			slug: 'phase',
			label: 'Phase',
			icon: 'layers',
			statuses: [
				{ id: 'planned', label: 'Planned', tone: 'neutral' },
				{ id: 'proposed', label: 'Proposed', tone: 'neutral' },
				{ id: 'todo', label: 'Todo', tone: 'neutral' },
				{ id: 'archived', label: 'Archived', tone: 'neutral' }
			],
			defaultStatus: 'planned',
			position: 2
		};
		const g = makeGraph([
			makeNode('a', 'task', 'done'),
			makeNode('b', 'task', 'doing'),
			makeNode('c', 'task', 'blocked'),
			makeNode('d', 'gate', 'open'),
			makeNode('e', 'phase', 'planned'),
			makeNode('f', 'phase', 'proposed'),
			makeNode('h', 'phase', 'todo'),
			makeNode('i', 'phase', 'archived')
		]);
		g.kinds = [...g.kinds, extraKind];
		const nodes = Object.fromEntries(g.nodes.map((n) => [n.key, n]));

		expect(stateToneOf(g, nodes.a!)).toBe('done');
		expect(stateDotTone(stateToneOf(g, nodes.a!))).toBe('success');
		expect(stateToneOf(g, nodes.b!)).toBe('active');
		expect(stateDotTone(stateToneOf(g, nodes.b!))).toBe('active');
		expect(stateToneOf(g, nodes.c!)).toBe('danger');
		expect(stateDotTone(stateToneOf(g, nodes.c!))).toBe('error');
		expect(stateToneOf(g, nodes.d!)).toBe('warning');
		expect(stateDotTone(stateToneOf(g, nodes.d!))).toBe('warning');
		expect(stateToneOf(g, nodes.e!)).toBe('planned');
		expect(stateDotTone(stateToneOf(g, nodes.e!))).toBe('planned');
		expect(stateToneOf(g, nodes.f!)).toBe('proposed');
		expect(stateDotTone(stateToneOf(g, nodes.f!))).toBe('proposed');
		expect(stateToneOf(g, nodes.h!)).toBe('todo');
		expect(stateDotTone(stateToneOf(g, nodes.h!))).toBe('todo');
		expect(stateToneOf(g, nodes.i!)).toBe('muted');
		expect(stateDotTone(stateToneOf(g, nodes.i!))).toBe('muted');
	});
});
