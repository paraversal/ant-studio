<script lang="ts" generics="T">
	import type { Snippet } from 'svelte';

	let {
		items,
		itemHeight = 36,
		height = 320,
		overscan = 4,
		row,
		label = 'List'
	}: {
		items: T[];
		itemHeight?: number;
		height?: number;
		overscan?: number;
		row: Snippet<[T, number]>;
		label?: string;
	} = $props();

	let scrollTop = $state(0);
	const start = $derived(Math.max(0, Math.floor(scrollTop / itemHeight) - overscan));
	const visible = $derived(
		items.slice(start, Math.ceil((scrollTop + height) / itemHeight) + overscan)
	);
</script>

<div
	class="viewport"
	role="list"
	aria-label={label}
	style:height={`${height}px`}
	onscroll={(event) => (scrollTop = event.currentTarget.scrollTop)}
>
	<div class="spacer" style:height={`${items.length * itemHeight}px`}>
		{#each visible as item, index (start + index)}
			<div
				class="row"
				role="listitem"
				style:height={`${itemHeight}px`}
				style:transform={`translateY(${(start + index) * itemHeight}px)`}
			>
				{@render row(item, start + index)}
			</div>
		{/each}
	</div>
</div>

<style>
	.viewport {
		overflow: auto;
		border-top: var(--line) solid var(--color-border);
	}

	.spacer {
		position: relative;
	}

	.row {
		position: absolute;
		left: 0;
		right: 0;
		padding: 0 var(--space-3);
		border-bottom: var(--line) solid var(--color-border);
	}
</style>
