<script lang="ts">
	import type { Snippet } from 'svelte';
	import Badge from './Badge.svelte';
	import Kbd from './Kbd.svelte';

	type Item = {
		href: string;
		label: string;
		count?: number;
		warning?: boolean;
		shortcut?: string;
	};

	let {
		brand,
		items,
		current,
		footer,
		children
	}: {
		brand?: string;
		items: Item[];
		current?: string;
		footer?: Snippet;
		children?: Snippet;
	} = $props();
</script>

<nav class="sidebar" aria-label="Main">
	<div class="drag-strip" data-tauri-drag-region aria-hidden="true"></div>
	{#if brand}<strong class="brand" data-tauri-drag-region>{brand}</strong>{/if}
	{#if children}{@render children()}{/if}
	{#if items.length}<ul>
			{#each items as item (item.href)}
				<li>
					<a
						href={item.href}
						aria-current={current === item.href ? 'page' : undefined}
						class:current={current === item.href}
					>
						<span class="label">{item.label}</span>
						{#if item.count !== undefined}
							<Badge variant={item.warning ? 'warning' : 'count'} count={item.count} />
						{/if}
						{#if item.shortcut}<Kbd spec={item.shortcut} />{/if}
					</a>
				</li>
			{/each}
		</ul>{/if}
	{#if footer}<div class="footer">{@render footer()}</div>{/if}
</nav>

<style>
	.sidebar {
		display: flex;
		flex-direction: column;
		gap: var(--space-6);
		height: 100vh;
		padding: var(--space-4) var(--space-3);
		overflow: auto;
		background: var(--color-bg-inset);
		border-right: var(--line) solid var(--color-rule);
	}

	.drag-strip {
		display: none;
	}

	:global(:root[data-os='mac'][data-tauri='true']) .sidebar {
		padding-top: 0;
	}

	:global(:root[data-os='mac'][data-tauri='true']) .drag-strip {
		display: block;
		flex: none;
		height: var(--space-8);
		margin: 0 calc(-1 * var(--space-3)) calc(-1 * var(--space-4));
	}

	.brand {
		padding: var(--space-2) var(--space-3);
		font-size: var(--text-md);
		font-weight: var(--weight-strong);
		line-height: var(--leading-tight);
	}

	ul {
		display: flex;
		flex-direction: column;
		gap: var(--space-1);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	a {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		min-height: var(--space-8);
		padding: 0 var(--space-3);
		border-radius: var(--radius-m);
		color: var(--color-fg-muted);
		text-decoration: none;
	}

	a:hover {
		background: var(--color-hover);
		color: var(--color-fg);
		text-decoration: none;
	}

	a.current {
		background: var(--color-surface);
		color: var(--color-fg);
		font-weight: var(--weight-strong);
	}

	.label {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.footer {
		margin-top: auto;
		padding-top: var(--space-4);
		border-top: var(--line) solid var(--color-rule);
	}
</style>
