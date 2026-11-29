<script lang="ts">
	import { detectPlatform, formatShortcut, type Platform } from '$kit/desktop/shortcuts.ts';

	let { spec, platform }: { spec: string; platform?: Platform } = $props();
	const shown = $derived(formatShortcut(spec, platform ?? detectPlatform()));
</script>

<kbd>{shown}</kbd>

<style>
	kbd {
		display: inline-flex;
		align-items: center;
		min-height: var(--space-5);
		padding: 0 var(--space-1);
		border: var(--line) solid var(--color-border);
		border-radius: var(--radius-s);
		background: var(--color-bg-inset);
		color: var(--color-fg-muted);
		font-family: inherit;
		font-size: var(--text-xs);
		font-weight: var(--weight-regular);
		white-space: nowrap;
	}
</style>
