<script lang="ts">
	import type { Snippet } from 'svelte';

	type Tab = {
		href: string;
		label: string;
		icon: Snippet;
		count?: number;
	};

	let { items, current }: { items: Tab[]; current?: string } = $props();
</script>

<nav class="tabs" aria-label="Main">
	{#each items as item (item.href)}
		{@const active = current === item.href}
		<a href={item.href} class:current={active} aria-current={active ? 'page' : undefined}>
			<span class="icon" aria-hidden="true">
				{@render item.icon()}
				{#if item.count}
					<span class="count">{item.count}</span>
				{/if}
			</span>
			<span class="label">{item.label}</span>
		</a>
	{/each}
</nav>

<style>
	.tabs {
		position: sticky;
		bottom: 0;
		z-index: 1;
		display: flex;
		justify-content: space-around;
		gap: var(--space-1);
		margin: 0;
		padding: var(--space-1) var(--space-2) calc(var(--space-1) + env(safe-area-inset-bottom));
		background: var(--color-bg);
		border-top: var(--line) solid var(--color-border);
	}

	a {
		display: flex;
		flex: 1;
		flex-direction: column;
		align-items: center;
		gap: var(--space-1);
		min-height: var(--space-12);
		padding: var(--space-1) var(--space-2);
		color: var(--color-fg-muted);
		font-size: var(--text-xs);
		line-height: var(--leading-tight);
		text-decoration: none;
		touch-action: manipulation;
	}

	a:hover {
		color: var(--color-fg);
	}

	a.current {
		color: var(--color-fg);
		font-weight: var(--weight-strong);
	}

	.icon {
		position: relative;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: var(--space-8);
		height: var(--space-6);
		border-radius: var(--radius-pill);
	}

	a.current .icon {
		background: var(--color-bg-inset);
	}

	.count {
		position: absolute;
		top: calc(var(--space-1) * -1);
		right: calc(var(--space-1) * -1);
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-width: var(--space-4);
		height: var(--space-4);
		padding: 0 var(--space-1);
		border-radius: var(--radius-pill);
		background: var(--color-fg);
		color: var(--color-bg);
		font-size: var(--text-xs);
		font-weight: var(--weight-strong);
	}

	.label {
		max-width: 100%;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
</style>
