<script lang="ts">
	import type { Snippet } from 'svelte';
	import { level } from '$kit/motion/mode.svelte.ts';
	import { rowIn } from '$kit/motion/effects.ts';

	export type Column = {
		key: string;
		label: string;
		align?: 'left' | 'right';
		width?: string;
		sortable?: boolean;
	};

	export type Row = Record<string, unknown>;

	let {
		columns,
		rows,
		cell,
		groupBy,
		rowKey,
		selectedKey,
		onselect,
		onsort,
		empty = 'Nothing here.'
	}: {
		columns: Column[];
		rows: Row[];
		cell?: Snippet<[Row, Column]>;
		groupBy?: (row: Row) => string | null;
		rowKey?: (row: Row, index: number) => string | number;
		selectedKey?: string | number | null;
		onselect?: (row: Row) => void;
		onsort?: (key: string, direction: 'asc' | 'desc') => void;
		empty?: string;
	} = $props();

	let sortKey = $state<string | null>(null);
	let direction = $state<'asc' | 'desc'>('asc');

	const sorted = $derived.by(() => {
		const key = sortKey;
		if (!key) return rows;
		return [...rows].sort((a, b) => {
			const left = a[key];
			const right = b[key];
			const result =
				typeof left === 'number' && typeof right === 'number'
					? left - right
					: String(left ?? '').localeCompare(String(right ?? ''));
			return direction === 'asc' ? result : -result;
		});
	});

	const groups = $derived.by(() => {
		const result: { name: string | null; rows: Row[] }[] = [];
		for (const row of sorted) {
			const name = groupBy?.(row) ?? null;
			const last = result[result.length - 1];
			if (last && last.name === name) last.rows.push(row);
			else result.push({ name, rows: [row] });
		}
		return result;
	});

	function toggle(column: Column): void {
		if (!column.sortable) return;
		const nextDirection = sortKey === column.key && direction === 'asc' ? 'desc' : 'asc';
		sortKey = column.key;
		direction = nextDirection;
		onsort?.(column.key, nextDirection);
	}
</script>

<div class="table-wrap">
	<table>
		<thead>
			<tr>
				{#each columns as column (column.key)}
					<th
						scope="col"
						style:width={column.width}
						style:text-align={column.align ?? 'left'}
						aria-sort={sortKey === column.key
							? direction === 'asc'
								? 'ascending'
								: 'descending'
							: undefined}
					>
						{#if column.sortable}
							<button type="button" onclick={() => toggle(column)}>
								{column.label}<span aria-hidden="true">
									{sortKey === column.key ? (direction === 'asc' ? ' ↑' : ' ↓') : ''}
								</span>
							</button>
						{:else}
							{column.label}
						{/if}
					</th>
				{/each}
			</tr>
		</thead>
		{#each groups as group, groupIndex (groupIndex)}
			{#if group.name}<tbody>
					<tr><th class="group" colspan={columns.length}>{group.name}</th></tr>
				</tbody>{/if}
			<tbody>
				{#each group.rows as row, index (rowKey?.(row, index) ?? index)}
					{@const key = rowKey?.(row, index) ?? index}
					<tr
						class:selected={selectedKey === key}
						in:rowIn={{ level: level('rowIn') }}
						onclick={() => onselect?.(row)}
						tabindex={onselect ? 0 : undefined}
						onkeydown={(event) => {
							if (onselect && (event.key === 'Enter' || event.key === ' ')) {
								event.preventDefault();
								onselect(row);
							}
						}}
					>
						{#each columns as column (column.key)}
							<td style:text-align={column.align ?? 'left'}>
								{#if cell}{@render cell(row, column)}{:else}{String(row[column.key] ?? '')}{/if}
							</td>
						{/each}
					</tr>
				{/each}
			</tbody>
		{/each}
	</table>
	{#if rows.length === 0}<p class="empty">{empty}</p>{/if}
</div>

<style>
	.table-wrap {
		overflow: auto;
		border-top: var(--line) solid var(--color-border);
	}

	table {
		width: 100%;
		border-collapse: collapse;
		table-layout: fixed;
	}

	thead {
		position: sticky;
		top: 0;
		z-index: 1;
		background: var(--color-bg);
	}

	th {
		padding: var(--space-2) var(--space-3);
		border-bottom: var(--line) solid var(--color-border);
		color: var(--color-fg-muted);
		font-size: var(--text-xs);
		font-weight: var(--weight-strong);
		text-align: left;
	}

	th button {
		padding: 0;
		border: none;
		background: none;
		color: inherit;
		font: inherit;
		cursor: default;
	}

	td {
		height: calc(var(--space-8) + var(--space-1));
		padding: 0 var(--space-3);
		border-bottom: var(--line) solid var(--color-border);
		font-size: var(--text-sm);
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	tbody tr:hover {
		background: var(--color-hover);
	}

	tbody tr.selected {
		background: var(--color-selection);
	}

	tbody tr[tabindex] {
		cursor: default;
	}

	.group {
		padding-top: var(--space-4);
		background: var(--color-bg);
		color: var(--color-fg-muted);
		font-size: var(--text-xs);
	}

	.empty {
		margin: 0;
		padding: var(--space-6) var(--space-3);
		color: var(--color-fg-muted);
	}
</style>
