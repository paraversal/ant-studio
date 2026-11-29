<script lang="ts">
	import type { Snippet } from 'svelte';
	import { trapFocus } from '$kit/ui/focus.ts';

	let {
		open = $bindable(false),
		title,
		onclose,
		children
	}: {
		open?: boolean;
		title?: string;
		onclose?: () => void;
		children: Snippet;
	} = $props();

	let dialog = $state<HTMLDialogElement>();
	let stop: (() => void) | undefined;

	$effect(() => {
		if (!dialog) return;
		if (open) {
			if (!dialog.open) {
				if (typeof dialog.showModal === 'function') dialog.showModal();
				else dialog.setAttribute('open', '');
			}
			stop?.();
			stop = trapFocus(dialog, { onEscape: close });
		} else {
			stop?.();
			stop = undefined;
			if (dialog.open) {
				if (typeof dialog.close === 'function') dialog.close();
				else dialog.removeAttribute('open');
			}
		}
		return () => stop?.();
	});

	function close(): void {
		open = false;
		onclose?.();
	}
</script>

<dialog
	bind:this={dialog}
	aria-label={title}
	oncancel={(event) => {
		event.preventDefault();
		close();
	}}
>
	<div class="sheet">
		{#if title}
			<header>
				<h2>{title}</h2>
				<button type="button" class="close" aria-label="Close" onclick={close}>×</button>
			</header>
		{/if}
		{@render children()}
	</div>
</dialog>

<style>
	dialog {
		width: min(520px, calc(100vw - var(--space-8)));
		max-height: 80vh;
		padding: 0;
		border: var(--line) solid var(--color-border);
		border-radius: var(--radius-l);
		background: var(--color-surface);
		color: var(--color-fg);
	}

	dialog::backdrop {
		background: color-mix(in oklch, var(--color-fg) 24%, transparent);
	}

	.sheet {
		display: flex;
		flex-direction: column;
		gap: var(--space-4);
		padding: var(--space-5);
	}

	header {
		display: flex;
		align-items: center;
		justify-content: space-between;
	}

	h2 {
		margin: 0;
		font-size: var(--text-lg);
		font-weight: var(--weight-strong);
	}

	.close {
		padding: 0 var(--space-1);
		border: none;
		background: none;
		color: var(--color-fg-muted);
		font-size: var(--text-lg);
		cursor: default;
	}

	@media (max-width: 640px) {
		dialog {
			width: 100vw;
			max-width: 100vw;
			margin: auto 0 0;
			border-radius: var(--radius-l) var(--radius-l) 0 0;
		}
	}
</style>
