<script lang="ts">
	import type { Snippet } from 'svelte';

	let {
		title,
		action,
		icon,
		children
	}: {
		title?: string;
		action?: Snippet;
		icon?: Snippet;
		children?: Snippet;
	} = $props();
</script>

<div class="empty">
	{#if icon}<span class="icon" aria-hidden="true">{@render icon()}</span>{/if}
	{#if title}<strong>{title}</strong>{/if}
	{#if children}{@render children()}{/if}
	{#if action}<div class="action">{@render action()}</div>{/if}
</div>

<style>
	.empty {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: var(--space-3);
		min-height: calc(var(--space-16) * 4);
		padding: var(--space-8);
		color: var(--color-fg-muted);
		text-align: center;
	}

	.icon {
		display: grid;
		place-items: center;
		color: var(--color-fg-subtle);
	}

	strong {
		color: var(--color-fg);
		font-size: var(--text-md);
		font-weight: var(--weight-strong);
	}

	.action {
		display: flex;
		gap: var(--space-2);
	}
</style>
