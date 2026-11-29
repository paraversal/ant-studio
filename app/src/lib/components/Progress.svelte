<script lang="ts">
	let {
		value,
		max = 100,
		label,
		segments
	}: {
		value?: number;
		max?: number;
		label?: string;
		segments?: { value: number; color: string; label?: string }[];
	} = $props();

	const total = $derived(max > 0 ? max : 1);
</script>

{#if segments}
	<div class="stack" role="img" aria-label={label ?? 'Parts of a whole'}>
		{#each segments as segment, index (index)}
			<span
				class="piece"
				style:width={`${Math.max(0, segment.value / total) * 100}%`}
				style:background={segment.color}
				title={segment.label}
			></span>
		{/each}
	</div>
{:else}
	<div
		class="track"
		role="progressbar"
		aria-label={label}
		aria-valuemin={0}
		aria-valuemax={max}
		aria-valuenow={value ?? 0}
	>
		<span class="fill" style:transform={`scaleX(${Math.max(0, Math.min(1, (value ?? 0) / total))})`}
		></span>
	</div>
{/if}

<style>
	.track,
	.stack {
		display: flex;
		width: 100%;
		height: var(--space-2);
		overflow: hidden;
		border-radius: var(--radius-pill);
		background: var(--color-bg-inset);
	}

	.fill {
		display: block;
		width: 100%;
		height: 100%;
		background: var(--color-accent);
		transform-origin: left center;
		transition: transform var(--motion-normal) var(--ease-out);
	}

	.piece {
		height: 100%;
	}
</style>
