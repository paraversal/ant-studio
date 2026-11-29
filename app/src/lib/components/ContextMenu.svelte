<script lang="ts">
	import type { Snippet } from 'svelte';
	import Kbd from './Kbd.svelte';
	import { untrack } from 'svelte';
	import { keepInside } from '$kit/ui/position.ts';

	type Item = {
		label: string;
		run: () => void;
		shortcut?: string;
		disabled?: boolean;
	};

	let {
		items,
		children,
		label = 'Actions'
	}: { items: Item[]; children: Snippet; label?: string } = $props();

	let trigger: HTMLSpanElement;
	let menu = $state<HTMLDivElement>();
	let open = $state(false);
	let point = $state({ left: 0, top: 0 });
	let previous: HTMLElement | null = null;

	function show(x: number, y: number): void {
		previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
		open = true;
		point = { left: x, top: y };
	}

	function close(): void {
		if (!open) return;
		open = false;
		previous?.focus();
	}

	function keyboard(event: KeyboardEvent): void {
		if (event.key !== 'ContextMenu' && !(event.key === 'F10' && event.shiftKey)) return;
		event.preventDefault();
		// The trigger has no box of its own, so measure what has focus inside it.
		const anchor = event.target instanceof Element ? event.target : trigger;
		const rect = anchor.getBoundingClientRect();
		show(rect.left, rect.bottom + 4);
	}

	function run(item: Item): void {
		if (item.disabled) return;
		close();
		item.run();
	}

	function onKey(event: KeyboardEvent): void {
		if (!open) return;
		const current = document.activeElement;
		const buttons = [...(menu?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? [])];
		const index = buttons.indexOf(current as HTMLButtonElement);
		if (event.key === 'Escape') {
			event.preventDefault();
			close();
		} else if (event.key === 'ArrowDown') {
			event.preventDefault();
			buttons[(index + 1) % buttons.length]?.focus();
		} else if (event.key === 'ArrowUp') {
			event.preventDefault();
			buttons[(Math.max(index, 0) - 1 + buttons.length) % buttons.length]?.focus();
		} else if (event.key === 'Tab') {
			close();
		}
	}

	$effect(() => {
		if (!open || !menu) return;
		const rect = menu.getBoundingClientRect();
		const { left, top } = untrack(() => point);
		point = keepInside({ left, top }, rect);
		menu.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus();
	});

	function closeOnPointer(event: PointerEvent): void {
		if (!open) return;
		if (event.target instanceof Element && menu?.contains(event.target)) return;
		open = false;
	}
	$effect(() => {
		if (!open) return;
		window.addEventListener('pointerdown', closeOnPointer, true);
		return () => window.removeEventListener('pointerdown', closeOnPointer, true);
	});
</script>

<svelte:window onkeydowncapture={onKey} />

<span
	class="trigger"
	bind:this={trigger}
	oncontextmenu={(event) => {
		event.preventDefault();
		show(event.clientX, event.clientY);
	}}
	onkeydown={keyboard}
	role="presentation"
>
	{@render children()}
</span>

{#if open}
	<div
		bind:this={menu}
		class="menu"
		role="menu"
		aria-label={label}
		style:left={`${point.left}px`}
		style:top={`${point.top}px`}
	>
		{#each items as item (item.label)}
			<button
				type="button"
				role="menuitem"
				disabled={item.disabled}
				onclick={() => run(item)}
				onkeydown={(event) => {
					if (event.key === 'Enter' || event.key === ' ') {
						event.preventDefault();
						run(item);
					}
				}}
			>
				<span>{item.label}</span>
				{#if item.shortcut}<Kbd spec={item.shortcut} />{/if}
			</button>
		{/each}
	</div>
{/if}

<style>
	.trigger {
		display: contents;
	}

	.menu {
		position: fixed;
		z-index: 25;
		display: flex;
		flex-direction: column;
		min-width: calc(var(--space-16) * 2);
		padding: var(--space-1);
		border: var(--line) solid var(--color-border);
		border-radius: var(--radius-m);
		background: var(--color-surface-raised);
	}

	button {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-4);
		min-height: var(--space-8);
		padding: 0 var(--space-2);
		border: none;
		border-radius: var(--radius-s);
		background: none;
		color: var(--color-fg);
		font-size: var(--text-sm);
		text-align: left;
		cursor: default;
	}

	button:hover:not(:disabled) {
		background: var(--color-hover);
	}

	button:disabled {
		opacity: 0.5;
	}
</style>
