<script lang="ts">
	import type { Snippet } from 'svelte';
	import { level } from '$kit/motion/mode.svelte.ts';
	import { press } from '$kit/motion/effects.ts';
	import Kbd from './Kbd.svelte';

	let {
		variant = 'secondary',
		busy = false,
		disabled = false,
		shortcut,
		icon,
		children,
		onclick,
		label,
		type = 'button'
	}: {
		label?: string;
		variant?: 'primary' | 'secondary' | 'danger';
		busy?: boolean;
		disabled?: boolean;
		shortcut?: string;
		icon?: Snippet;
		children: Snippet;
		onclick?: (event: MouseEvent) => void;
		type?: 'button' | 'submit';
	} = $props();

	const motionLevel = $derived(level('press'));

	function click(event: MouseEvent): void {
		if (busy || disabled) {
			event.preventDefault();
			return;
		}
		onclick?.(event);
	}
</script>

<button
	{type}
	aria-label={label}
	title={label}
	class={variant}
	disabled={disabled || busy}
	aria-busy={busy || undefined}
	onclick={click}
	use:press={() => motionLevel}
>
	{#if busy}<span class="spinner" aria-hidden="true"></span>{/if}
	{#if icon}<span class="icon" aria-hidden="true">{@render icon()}</span>{/if}
	<span class="label">{@render children()}</span>
	{#if shortcut}<Kbd spec={shortcut} />{/if}
</button>

<style>
	button {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: var(--space-2);
		min-height: var(--space-8);
		padding: 0 var(--space-3);
		border: var(--line) solid transparent;
		border-radius: var(--radius-field);
		background: none;
		color: var(--color-fg);
		font-size: var(--text-sm);
		font-weight: var(--weight-strong);
		line-height: var(--leading-tight);
		white-space: nowrap;
		cursor: default;
	}

	.primary {
		background: var(--color-accent);
		color: var(--color-on-accent);
	}

	.secondary {
		border-color: var(--color-border);
		background: var(--color-surface);
	}

	.secondary:hover:not(:disabled) {
		background: var(--color-hover);
	}

	.danger {
		border-color: var(--color-error);
		color: var(--color-error);
	}

	.danger:hover:not(:disabled) {
		background: var(--color-hover);
	}

	button:disabled {
		opacity: 0.55;
	}

	.icon {
		display: inline-flex;
	}

	.label {
		display: inline-flex;
		align-items: center;
	}

	.spinner {
		width: var(--space-2);
		height: var(--space-2);
		border: var(--focus-width) solid currentColor;
		border-top-color: transparent;
		border-radius: var(--radius-pill);
		animation: spin var(--motion-slow) linear infinite;
	}

	@keyframes spin {
		to {
			transform: rotate(1turn);
		}
	}
</style>
