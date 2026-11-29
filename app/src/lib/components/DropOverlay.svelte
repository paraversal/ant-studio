<script lang="ts">
	import { level } from '$kit/motion/mode.svelte.ts';
	import { pop } from '$kit/motion/effects.ts';

	let { active, label = 'Drop a file' }: { active: boolean; label?: string } = $props();
</script>

{#if active}
	<div class="overlay" role="status" in:pop={{ level: level('page') }}>
		<div class="box">{label}</div>
	</div>
{/if}

<style>
	.overlay {
		position: fixed;
		inset: var(--space-4);
		z-index: 60;
		display: grid;
		place-items: center;
		border: var(--focus-width) dashed var(--color-accent);
		border-radius: var(--radius-l);
		background: color-mix(in oklch, var(--color-accent) 10%, var(--color-bg));
		pointer-events: none;
	}

	.box {
		padding: var(--space-3) var(--space-5);
		border-radius: var(--radius-m);
		background: var(--color-surface-raised);
		color: var(--color-fg);
		font-size: var(--text-sm);
		font-weight: var(--weight-strong);
	}
</style>
