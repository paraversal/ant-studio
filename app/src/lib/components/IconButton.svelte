<script lang="ts">
	import type { Snippet } from 'svelte';
	import { level } from '$kit/motion/mode.svelte.ts';
	import { press } from '$kit/motion/effects.ts';

	let {
		label,
		children,
		onclick,
		disabled = false,
		variant = 'ghost',
		type = 'button'
	}: {
		label: string;
		children: Snippet;
		onclick?: (event: MouseEvent) => void;
		disabled?: boolean;
		variant?: 'ghost' | 'danger';
		type?: 'button' | 'submit';
	} = $props();

	const motionLevel = $derived(level('press'));
</script>

<button
	{type}
	class={variant}
	aria-label={label}
	title={label}
	{disabled}
	{onclick}
	use:press={() => motionLevel}
>
	{@render children()}
</button>

<style>
	button {
		display: inline-grid;
		place-items: center;
		width: var(--space-8);
		height: var(--space-8);
		padding: 0;
		border: var(--line) solid transparent;
		border-radius: var(--radius-field);
		background: none;
		color: var(--color-fg-muted);
		cursor: default;
	}

	button:hover:not(:disabled) {
		background: var(--color-hover);
		color: var(--color-fg);
	}

	.danger {
		color: var(--color-error);
	}

	button:disabled {
		opacity: 0.55;
	}
</style>
