<script lang="ts">
	let {
		tone = 'muted',
		label
	}: { tone?: 'muted' | 'info' | 'success' | 'warning' | 'error'; label?: string } = $props();
</script>

<span class="dot {tone}" role={label ? 'img' : undefined} aria-label={label} title={label}></span>

<style>
	.dot {
		display: inline-block;
		width: var(--space-2);
		height: var(--space-2);
		border-radius: var(--radius-pill);
		background: var(--color-fg-subtle);
		flex: none;
	}

	.info {
		background: var(--color-info);
	}

	.success {
		background: var(--color-success);
	}

	.warning {
		background: var(--color-warning);
	}

	.error {
		background: var(--color-error);
	}
</style>
