<script lang="ts">
	import Sheet from './Sheet.svelte';

	let {
		open = $bindable(false),
		groups,
		onclose
	}: {
		open?: boolean;
		groups: { scope: string; rows: { keys: string; label: string }[] }[];
		onclose?: () => void;
	} = $props();
</script>

<Sheet bind:open title="Keyboard" {onclose}>
	{#each groups as group (group.scope)}
		<section>
			<h3>{group.scope}</h3>
			<dl>
				{#each group.rows as row (row.keys)}
					<dt><kbd>{row.keys}</kbd></dt>
					<dd>{row.label}</dd>
				{/each}
			</dl>
		</section>
	{/each}
</Sheet>

<style>
	section {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
	}

	h3 {
		margin: 0;
		color: var(--color-fg-muted);
		font-size: var(--text-xs);
		font-weight: var(--weight-strong);
		text-transform: capitalize;
	}

	dl {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		gap: var(--space-2) var(--space-4);
		margin: 0;
	}

	dt {
		text-align: right;
	}

	dd {
		margin: 0;
		color: var(--color-fg-muted);
		font-size: var(--text-sm);
	}

	kbd {
		padding: 0 var(--space-1);
		border: var(--line) solid var(--color-border);
		border-radius: var(--radius-s);
		background: var(--color-bg-inset);
		color: var(--color-fg);
		font-family: inherit;
		font-size: var(--text-xs);
		white-space: nowrap;
	}
</style>
