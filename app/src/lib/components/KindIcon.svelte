<script lang="ts">
	import { iconPaths } from '#lib/graph/icons';

	let { name, size = 16 }: { name: string; size?: number } = $props();
	const paths = $derived(iconPaths[name] ?? iconPaths.fallback ?? []);
</script>

<svg
	width={size}
	height={size}
	viewBox="0 0 24 24"
	fill="none"
	stroke="currentColor"
	stroke-width="1.7"
	stroke-linecap="round"
	stroke-linejoin="round"
	aria-hidden="true"
>
	{#each paths as path (path)}
		<path d={path} />
	{/each}
</svg>
