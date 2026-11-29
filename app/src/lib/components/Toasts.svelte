<script lang="ts">
	import { level } from '$kit/motion/mode.svelte.ts';
	import { pop } from '$kit/motion/effects.ts';
	import Dot from './Dot.svelte';
	import { dismissToast, toasts } from '$kit/ui/toasts.svelte.ts';

	const tone = {
		info: 'info',
		done: 'success',
		problem: 'error'
	} as const;
</script>

<div class="toasts" aria-live="polite" aria-label="Messages">
	{#each toasts.items as toast (toast.id)}
		<div class="toast" role="status" in:pop={{ level: level('toast') }}>
			<Dot tone={tone[toast.tone]} />
			<span class="text">{toast.text}</span>
			{#if toast.action}
				<button
					type="button"
					class="action"
					onclick={() => {
						toast.action?.run();
						dismissToast(toast.id);
					}}
				>
					{toast.action.label}
				</button>
			{/if}
			<button
				type="button"
				class="close"
				aria-label="Dismiss"
				onclick={() => dismissToast(toast.id)}
			>
				×
			</button>
		</div>
	{/each}
</div>

<style>
	.toasts {
		position: fixed;
		right: var(--space-4);
		bottom: var(--space-4);
		z-index: 30;
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
		pointer-events: none;
	}

	.toast {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		min-width: calc(var(--space-16) * 4);
		max-width: calc(var(--space-16) * 8);
		padding: var(--space-2) var(--space-3);
		border: var(--line) solid var(--color-border);
		border-radius: var(--radius-m);
		background: var(--color-surface-raised);
		color: var(--color-fg);
		pointer-events: auto;
	}

	.text {
		flex: 1;
		min-width: 0;
		font-size: var(--text-sm);
	}

	.action {
		padding: 0;
		border: none;
		background: none;
		color: var(--color-link);
		font-size: var(--text-xs);
		font-weight: var(--weight-strong);
		cursor: default;
	}

	.close {
		padding: 0 var(--space-1);
		border: none;
		background: none;
		color: var(--color-fg-muted);
		font-size: var(--text-md);
		cursor: default;
	}
</style>
