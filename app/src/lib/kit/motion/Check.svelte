<!-- kit:motion@1.0.1 — library file, do not edit. Update with: kit update motion -->
<script lang="ts">
	import { draw } from './effects.ts';
	import { level as appLevel, type Level } from './mode.svelte.ts';

	let {
		size = 16,
		level: forced,
		checked = true
	}: { size?: number; level?: Level; checked?: boolean } = $props();

	// A check answers a press, so it moves as the app's presses do.
	const motionLevel = $derived(forced ?? appLevel('press'));
</script>

{#if checked}
	<svg
		width={size}
		height={size}
		viewBox="0 0 24 24"
		fill="none"
		stroke="currentColor"
		stroke-width="2"
		stroke-linecap="round"
		stroke-linejoin="round"
		aria-hidden="true"
	>
		<path d="M20 6L9 17l-5-5" use:draw={motionLevel} />
	</svg>
{/if}

<style>
	svg {
		flex: none;
	}
</style>
