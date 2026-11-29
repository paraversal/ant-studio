<script lang="ts">
	import Button from './Button.svelte';
	import SearchField from './SearchField.svelte';
	import type { GraphDto } from '#lib/ipc/bindings';
	import { filterActive, type Filter } from '#lib/graph/model';

	let {
		graph,
		filter = $bindable(),
		shown,
		total,
		onclear
	}: {
		graph: GraphDto;
		filter: Filter;
		shown: number;
		total: number;
		onclear: () => void;
	} = $props();

	let root: HTMLDivElement;
	function closeMenus(target: EventTarget | null) {
		for (const menu of root.querySelectorAll('details[open]'))
			if (!(target instanceof Node && menu.contains(target))) menu.removeAttribute('open');
	}
	const active = $derived(filterActive(filter));
	const kindCount = $derived(filter.kinds.size);
	const statusCount = $derived(filter.statuses.size);
	const statusKinds = $derived(
		filter.kinds.size > 0 ? graph.kinds.filter((kind) => filter.kinds.has(kind.slug)) : graph.kinds
	);

	function toggleKind(slug: string): void {
		const kinds = new Set(filter.kinds);
		if (kinds.has(slug)) kinds.delete(slug);
		else kinds.add(slug);
		const allowed = new Set(
			graph.kinds
				.filter((kind) => kinds.size === 0 || kinds.has(kind.slug))
				.flatMap((kind) => kind.statuses.map((status) => `${kind.slug}/${status.id}`))
		);
		const statuses = new Set([...filter.statuses].filter((id) => allowed.has(id)));
		filter = { ...filter, kinds, statuses };
	}

	function toggleStatus(id: string): void {
		const statuses = new Set(filter.statuses);
		if (statuses.has(id)) statuses.delete(id);
		else statuses.add(id);
		filter = { ...filter, statuses };
	}

	function toggleAttention(): void {
		filter = { ...filter, attention: !filter.attention };
	}
</script>

<svelte:window
	onpointerdown={(event) => closeMenus(event.target)}
	onfocusin={(event) => closeMenus(event.target)}
/>
<div class="filters" bind:this={root}>
	<div class="search">
		<SearchField
			value={filter.search}
			placeholder="Search nodes"
			oninput={(value) => (filter = { ...filter, search: value })}
			onclear={() => (filter = { ...filter, search: '' })}
		/>
	</div>

	<details class="menu" name="graph-filter">
		<summary>
			Kind{#if kindCount > 0}<span class="badge">{kindCount}</span>{/if}
		</summary>
		<div class="list">
			{#each graph.kinds as kind (kind.slug)}
				<label>
					<input
						type="checkbox"
						checked={filter.kinds.has(kind.slug)}
						onchange={() => toggleKind(kind.slug)}
					/>
					{kind.label}
				</label>
			{/each}
		</div>
	</details>

	<details class="menu" name="graph-filter">
		<summary>
			Status{#if statusCount > 0}<span class="badge">{statusCount}</span>{/if}
		</summary>
		<div class="list">
			{#each statusKinds as kind (kind.slug)}
				<div class="group">
					<span class="group-label">{kind.label}</span>
					{#each kind.statuses as status (status.id)}
						<label>
							<input
								type="checkbox"
								checked={filter.statuses.has(`${kind.slug}/${status.id}`)}
								onchange={() => toggleStatus(`${kind.slug}/${status.id}`)}
							/>
							{status.label}
						</label>
					{/each}
				</div>
			{/each}
		</div>
	</details>

	<button
		type="button"
		class="attention"
		class:on={filter.attention}
		aria-pressed={filter.attention}
		onclick={toggleAttention}
	>
		Attention
	</button>

	<span class="count" aria-live="polite">
		{active ? `${shown} of ${total}` : `${total} ${total === 1 ? 'node' : 'nodes'}`}
	</span>
	{#if active}
		<Button onclick={onclear}>Clear filters</Button>
	{/if}
</div>

<style>
	.filters {
		width: 100%;
		flex-wrap: wrap;
		display: flex;
		align-items: center;
		gap: var(--space-2);
	}

	.search {
		min-width: calc(var(--space-16) * 2);
		flex: 1;
		max-width: calc(var(--space-16) * 4);
	}

	.menu {
		position: relative;
	}

	summary {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
		min-height: var(--space-8);
		padding: 0 var(--space-3);
		border: var(--line) solid var(--color-border);
		border-radius: var(--radius-field);
		background: var(--color-surface);
		font-size: var(--text-sm);
		white-space: nowrap;
		cursor: default;
		list-style: none;
	}

	summary::-webkit-details-marker {
		display: none;
	}

	.menu[open] summary {
		border-color: var(--color-accent);
	}

	summary:hover,
	.attention:hover {
		background: var(--color-hover);
	}

	.badge {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-width: var(--space-4);
		height: var(--space-4);
		padding: 0 var(--space-1);
		border-radius: var(--radius-pill);
		background: var(--color-accent);
		color: var(--color-on-accent);
		font-size: var(--text-xs);
		font-variant-numeric: tabular-nums;
	}

	.list {
		position: absolute;
		top: calc(100% + var(--space-1));
		left: 0;
		z-index: 10;
		display: flex;
		flex-direction: column;
		gap: var(--space-1);
		min-width: calc(var(--space-16) * 3);
		max-height: calc(var(--space-16) * 6);
		padding: var(--space-2);
		overflow: auto;
		border: var(--line) solid var(--color-border);
		border-radius: var(--radius-m);
		background: var(--color-surface-raised);
	}

	.group {
		display: flex;
		flex-direction: column;
		gap: var(--space-1);
	}

	.group-label {
		padding: var(--space-1) var(--space-2) 0;
		color: var(--color-fg-muted);
		font-size: var(--text-xs);
	}

	label {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		min-height: var(--space-6);
		padding: 0 var(--space-2);
		border-radius: var(--radius-s);
		font-size: var(--text-xs);
	}

	label:hover {
		background: var(--color-hover);
	}

	input {
		width: auto;
		margin: 0;
	}

	.attention {
		min-height: var(--space-8);
		padding: 0 var(--space-3);
		border: var(--line) solid var(--color-border);
		border-radius: var(--radius-field);
		background: var(--color-surface);
		color: var(--color-fg);
		font: inherit;
		font-size: var(--text-sm);
		white-space: nowrap;
		cursor: default;
	}

	.attention.on {
		border-color: var(--color-warning);
		color: var(--color-warning);
		font-weight: var(--weight-strong);
	}

	.count {
		margin-left: auto;
		color: var(--color-fg-muted);
		font-size: var(--text-xs);
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}
</style>
