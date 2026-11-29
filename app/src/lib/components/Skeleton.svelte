<script lang="ts">
	let {
		width = '100%',
		height = 'var(--space-3)',
		lines = 1
	}: { width?: string; height?: string; lines?: number } = $props();
</script>

<span class="skeleton" aria-hidden="true">
	{#each Array.from({ length: Math.max(1, lines) }) as _, index (index)}
		<span style:width={index === lines - 1 && lines > 1 ? '70%' : width} style:height></span>
	{/each}
</span>

<style>
	.skeleton {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
		width: 100%;
	}

	.skeleton > span {
		display: block;
		border-radius: var(--radius-s);
		background: var(--color-fg-subtle);
		animation: pulse var(--motion-slow) var(--ease-out) infinite alternate;
	}

	@keyframes pulse {
		from {
			opacity: 0.25;
		}
		to {
			opacity: 0.55;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.skeleton > span {
			animation: none;
			opacity: 0.35;
		}
	}
</style>
