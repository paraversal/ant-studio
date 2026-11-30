import '#lib/motion/choices';
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GraphDto } from '#lib/ipc/bindings';
import type { NodeDraft } from '#lib/graph/model';
import NodePanel from './NodePanel.svelte';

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
			counts: { nodes: 1, edges: 0, kinds: 1, active: 0, attention: 0 },
			lastEventAt: null
		},
		kinds: [
			{
				id: 1,
				slug: 'note',
				label: 'Note',
				icon: 'sticky-note',
				statuses: [
					{ id: 'open', label: 'Open', tone: 'neutral' },
					{ id: 'archived', label: 'Archived', tone: 'neutral' }
				],
				defaultStatus: 'open',
				position: 0
			}
		],
		edgeKinds: [],
		nodes: [
			{
				id: 1,
				key: 'n-1',
				kindId: 1,
				kindSlug: 'note',
				title: 'Initial',
				body: 'First',
				status: 'open',
				x: 0,
				y: 0,
				updatedAt: 0
			}
		],
		edges: [],
		version: 1
	};
}

describe('NodePanel auto-save', () => {
	beforeEach(() => {
		vi.useFakeTimers();
		if (typeof Element.prototype.animate !== 'function') {
			Element.prototype.animate = () => ({ cancel() {}, finish() {} }) as unknown as Animation;
		}
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	it('auto-saves note body edits on debounce and on blur without Cmd+Enter', async () => {
		const host = document.createElement('div');
		document.body.appendChild(host);
		const onautosave = vi.fn();
		const draft: NodeDraft = $state({
			key: 'n-1',
			title: 'Initial',
			kind: 'note',
			status: 'open',
			body: 'First',
			x: 0,
			y: 0
		});

		const props = $state({
			graph: makeGraph(),
			draft,
			mode: 'edit' as const,
			dirty: false,
			openToken: 1,
			onclose: () => {},
			onsave: () => {},
			onautosave,
			ondelete: () => {},
			onlink: async () => true,
			onunlink: () => {},
			onselect: () => {}
		});

		const app = mount(NodePanel, { target: host, props });
		flushSync();

		const textarea = host.querySelector('#panel-body') as HTMLTextAreaElement;
		expect(textarea).not.toBeNull();
		// No Save button required in edit mode.
		expect(
			Array.from(host.querySelectorAll('button')).some((b) => b.textContent?.includes('Save'))
		).toBe(false);

		textarea.value = 'Updated note';
		props.dirty = true;
		textarea.dispatchEvent(new Event('input', { bubbles: true }));
		flushSync();

		expect(onautosave).not.toHaveBeenCalled();
		vi.advanceTimersByTime(500);
		expect(onautosave).toHaveBeenCalledTimes(1);

		textarea.value = 'Updated on blur';
		props.dirty = true;
		textarea.dispatchEvent(new Event('input', { bubbles: true }));
		textarea.dispatchEvent(new Event('blur', { bubbles: true }));
		expect(onautosave).toHaveBeenCalledTimes(2);

		const selects = host.querySelectorAll('select');
		const statusSelect = selects[1] as HTMLSelectElement;
		statusSelect.value = 'archived';
		statusSelect.dispatchEvent(new Event('change', { bubbles: true }));
		await Promise.resolve();
		expect(onautosave).toHaveBeenCalledTimes(3);

		unmount(app);
		host.remove();
	});
});
