<script lang="ts">
	import type { Snippet } from 'svelte';

	let {
		sidebar,
		panel,
		children,
		flush = false
	}: { sidebar: Snippet; panel?: Snippet; children: Snippet; flush?: boolean } = $props();
</script>

<div class="shell">
	{@render sidebar()}
	<main class="content" class:flush>{@render children()}</main>
	{#if panel}<div class="panel-slot">{@render panel()}</div>{/if}
</div>

<style>
	.shell {
		position: relative;
		display: grid;
		grid-template-columns: var(--sidebar-width) minmax(0, 1fr) auto;
		height: 100vh;
		overflow: hidden;
		background: var(--color-bg);
	}

	.content {
		overflow: auto;
		min-width: 0;
		padding: var(--content-padding);
	}

	.content.flush {
		padding: 0;
		overflow: hidden;
	}

	.panel-slot {
		display: flex;
		min-width: 0;
	}

	@media (max-width: 1100px) {
		.panel-slot {
			position: absolute;
			top: 0;
			right: 0;
			bottom: 0;
			z-index: 20;
		}
	}
</style>
