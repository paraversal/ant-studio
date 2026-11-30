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
	<main class="content" class:flush>
		{#if !flush}<div class="top-drag" data-tauri-drag-region aria-hidden="true"></div>{/if}
		{@render children()}
	</main>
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

	.top-drag {
		display: none;
	}

	:global(:root[data-os='mac'][data-tauri='true']) .top-drag {
		display: block;
		height: var(--content-padding);
		margin: calc(-1 * var(--content-padding)) calc(-1 * var(--content-padding)) 0;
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
