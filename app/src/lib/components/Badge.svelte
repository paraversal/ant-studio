<script lang="ts">
	import type { Snippet } from 'svelte';

	let {
		variant = 'neutral',
		count,
		children
	}: {
		variant?: 'neutral' | 'warning' | 'count';
		count?: number;
		children?: Snippet;
	} = $props();
</script>

<span class="badge {variant}">
	{#if variant === 'count' || count !== undefined}{count ?? 0}{:else}{@render children?.()}{/if}
</span>

<style>
	.badge {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-width: var(--space-5);
		min-height: var(--space-4);
		padding: 0 var(--space-1);
		border-radius: var(--radius-pill);
		background: var(--color-bg-inset);
		color: var(--color-fg-muted);
		font-size: var(--text-xs);
		font-weight: var(--weight-strong);
		font-variant-numeric: tabular-nums;
		line-height: var(--leading-tight);
	}

	.warning {
		background: var(--color-warning);
		color: var(--color-bg);
	}

	.count {
		min-width: var(--space-5);
		background: var(--color-surface-raised);
		color: var(--color-fg-muted);
	}
</style>
