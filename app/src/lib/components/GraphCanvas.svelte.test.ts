import { mount, unmount } from 'svelte';
import { flushSync } from 'svelte';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { GraphDto } from '#lib/ipc/bindings';
import GraphCanvas from './GraphCanvas.svelte';

function makeGraph(): GraphDto {
	return {
		project: {
			id: 1,
			slug: 'demo',
			name: 'Demo',
			description: '',
			path: null,
			createdAt: 0,
			updatedAt: 0,
			archivedAt: null,
			counts: { nodes: 3, edges: 2, kinds: 1, active: 0, attention: 0 },
			lastEventAt: null
		},
		kinds: [
			{
				id: 1,
				slug: 'task',
				label: 'Task',
				icon: 'list-checks',
				statuses: [{ id: 'todo', label: 'Todo', tone: 'neutral' }],
				defaultStatus: 'todo',
				position: 0
			}
		],
		edgeKinds: [
			{
				id: 1,
				slug: 'blocks',
				label: 'blocks',
				inverseLabel: 'blocked by',
				style: 'solid',
				position: 0
			}
		],
		nodes: [
			{
				id: 1,
				key: 'a',
				kindId: 1,
				kindSlug: 'task',
				title: 'Alpha',
				body: '',
				status: 'todo',
				x: 0,
				y: 0,
				updatedAt: 0
			},
			{
				id: 2,
				key: 'b',
				kindId: 1,
				kindSlug: 'task',
				title: 'Beta',
				body: '',
				status: 'todo',
				x: 220,
				y: 0,
				updatedAt: 0
			},
			{
				id: 3,
				key: 'c',
				kindId: 1,
				kindSlug: 'task',
				title: 'Gamma',
				body: '',
				status: 'todo',
				x: 440,
				y: 0,
				updatedAt: 0
			}
		],
		edges: [
			{ id: 10, kindId: 1, kindSlug: 'blocks', fromKey: 'a', toKey: 'b', note: '' },
			{ id: 11, kindId: 1, kindSlug: 'blocks', fromKey: 'b', toKey: 'c', note: '' }
		],
		version: 1
	};
}

describe('GraphCanvas', () => {
	beforeEach(() => {
		if (typeof globalThis.ResizeObserver === 'undefined') {
			globalThis.ResizeObserver = class {
				observe() {}
				unobserve() {}
				disconnect() {}
			};
		}
		if (typeof HTMLElement.prototype.setPointerCapture !== 'function') {
			HTMLElement.prototype.setPointerCapture = () => {};
		}
	});

	it('renders focused node edges in .edges-top above nodes and switches cleanly between nodes', () => {
		const host = document.createElement('div');
		document.body.appendChild(host);
		const graph = makeGraph();
		const props = $state<{
			graph: GraphDto;
			positions: Record<string, { x: number; y: number }>;
			selectedKey: string | null;
			visible: Set<string>;
			onselect: () => void;
			ondeselect: () => void;
			onopen: () => void;
			onmove: () => void;
		}>({
			graph,
			positions: { a: { x: 0, y: 0 }, b: { x: 220, y: 0 }, c: { x: 440, y: 0 } },
			selectedKey: 'a',
			visible: new Set(['a', 'b', 'c']),
			onselect: () => {},
			ondeselect: () => {},
			onopen: () => {},
			onmove: () => {}
		});

		const app = mount(GraphCanvas, { target: host, props });
		flushSync();

		expect(host.querySelectorAll('.edges-top .edge.highlighted')).toHaveLength(1);
		expect(host.querySelectorAll('svg.edges:not(.edges-top) .line')).toHaveLength(1);

		// Switch selection from 'a' (1 edge) to 'b' (2 edges).
		props.selectedKey = 'b';
		flushSync();

		expect(host.querySelectorAll('.edges-top .edge.highlighted')).toHaveLength(2);
		expect(host.querySelectorAll('svg.edges:not(.edges-top) .line')).toHaveLength(0);

		// Switch selection from 'b' (2 edges) to 'c' (1 edge).
		props.selectedKey = 'c';
		flushSync();

		expect(host.querySelectorAll('.edges-top .edge.highlighted')).toHaveLength(1);
		expect(host.querySelectorAll('svg.edges:not(.edges-top) .line')).toHaveLength(1);

		// Deselecting clears .edges-top completely.
		props.selectedKey = null;
		flushSync();
		expect(host.querySelector('.edges-top')).toBeNull();
		expect(host.querySelectorAll('svg.edges:not(.edges-top) .line')).toHaveLength(2);

		unmount(app);
		host.remove();
	});

	it('calls ondeselect on empty canvas click, but not when panning', () => {
		const host = document.createElement('div');
		document.body.appendChild(host);
		const ondeselect = vi.fn();

		const app = mount(GraphCanvas, {
			target: host,
			props: {
				graph: makeGraph(),
				positions: { a: { x: 0, y: 0 }, b: { x: 220, y: 0 }, c: { x: 440, y: 0 } },
				selectedKey: 'a',
				visible: new Set(['a', 'b', 'c']),
				onselect: () => {},
				ondeselect,
				onopen: () => {},
				onmove: () => {}
			}
		});
		flushSync();

		const plane = host.querySelector('.plane') as HTMLElement;
		plane.dispatchEvent(
			new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: 10, clientY: 10 })
		);
		plane.dispatchEvent(
			new MouseEvent('pointerup', { bubbles: true, button: 0, clientX: 11, clientY: 11 })
		);
		expect(ondeselect).toHaveBeenCalledTimes(1);

		// Panning >= 4px should not deselect.
		plane.dispatchEvent(
			new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: 10, clientY: 10 })
		);
		plane.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 40, clientY: 40 }));
		plane.dispatchEvent(
			new MouseEvent('pointerup', { bubbles: true, button: 0, clientX: 40, clientY: 40 })
		);
		expect(ondeselect).toHaveBeenCalledTimes(1);

		unmount(app);
		host.remove();
	});
});
