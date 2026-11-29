<script lang="ts">
	let {
		label,
		count,
		active = false,
		onclick
	}: {
		label: string;
		count?: number;
		active?: boolean;
		onclick?: () => void;
	} = $props();
</script>

<button type="button" class:active aria-pressed={active} {onclick}>
	{label}
	{#if count !== undefined}<span class="count">{count}</span>{/if}
</button>

<style>
	button {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
		min-height: var(--space-6);
		padding: 0 var(--space-2);
		border: var(--line) solid var(--color-border);
		border-radius: var(--radius-pill);
		background: none;
		color: var(--color-fg);
		font-size: var(--text-xs);
		cursor: default;
	}

	.active {
		border-color: var(--color-accent);
		background: var(--color-accent);
		color: var(--color-on-accent);
		font-weight: var(--weight-strong);
	}

	.count {
		color: var(--color-fg-muted);
		font-variant-numeric: tabular-nums;
	}

	.active .count {
		color: var(--color-on-accent);
	}
</style>
