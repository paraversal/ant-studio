<script lang="ts">
	let {
		tone = 'muted',
		label
	}: {
		tone?:
			| 'muted'
			| 'info'
			| 'active'
			| 'success'
			| 'warning'
			| 'error'
			| 'proposed'
			| 'planned'
			| 'todo';
		label?: string;
	} = $props();
</script>

<span class="dot {tone}" role={label ? 'img' : undefined} aria-label={label} title={label}></span>

<style>
	.dot {
		display: inline-block;
		width: var(--space-2);
		height: var(--space-2);
		border-radius: var(--radius-pill);
		background: var(--color-series-8);
		flex: none;
	}

	.info {
		background: var(--color-info);
	}

	.active {
		background: var(--color-series-1);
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

	.proposed {
		background: var(--color-series-4);
	}

	.planned {
		background: var(--color-series-8);
	}

	.todo {
		background: var(--color-series-7);
	}
</style>
