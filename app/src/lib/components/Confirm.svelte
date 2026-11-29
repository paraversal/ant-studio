<script lang="ts">
	import { trapFocus } from '$kit/ui/focus.ts';
	import { place } from '$kit/ui/position.ts';

	let {
		open = $bindable(false),
		message = 'Delete?',
		confirmLabel = 'Delete',
		onconfirm,
		oncancel,
		anchor = null
	}: {
		open?: boolean;
		message?: string;
		confirmLabel?: string;
		onconfirm: () => void;
		oncancel?: () => void;
		anchor?: HTMLElement | null;
	} = $props();

	let popover = $state<HTMLElement>();
	let cancelButton = $state<HTMLButtonElement>();
	let position = $state<{ left: number; top: number } | null>(null);

	$effect(() => {
		if (!open) return;
		if (anchor && popover) {
			const point = place(anchor, popover, { gap: 6 });
			position = { left: point.left, top: point.top };
		} else {
			position = null;
		}
	});

	// Start on the reversible action and restore focus when the confirmation closes.
	$effect(() => {
		const button = cancelButton;
		if (!open || !button || !popover) return;
		return trapFocus(popover, { initial: button, onEscape: cancel });
	});

	function cancel(): void {
		open = false;
		oncancel?.();
	}

	function confirm(): void {
		open = false;
		onconfirm();
	}
</script>

<svelte:window
	onkeydowncapture={(event) => {
		// Capture, so a panel behind this one sees the event as handled.
		if (!open || event.key !== 'Escape' || event.defaultPrevented) return;
		event.preventDefault();
		cancel();
	}}
/>

{#if open}
	{#if anchor === null}<div class="scrim"></div>{/if}
	<div
		bind:this={popover}
		class="confirm"
		class:floating={anchor !== null}
		style:left={position ? `${position.left}px` : undefined}
		style:top={position ? `${position.top}px` : undefined}
		role="alertdialog"
		aria-modal="true"
		aria-label={message}
	>
		<p>{message}</p>
		<div class="actions">
			<button type="button" class="cancel" bind:this={cancelButton} onclick={cancel}>Cancel</button>
			<button type="button" class="danger" onclick={confirm}>
				{confirmLabel}
			</button>
		</div>
	</div>
{/if}

<style>
	.confirm {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
		padding: var(--space-3);
		border: var(--line) solid var(--color-border);
		border-radius: var(--radius-m);
		background: var(--color-surface-raised);
		z-index: 20;
	}

	.scrim {
		position: fixed;
		inset: 0;
		z-index: 19;
		background: color-mix(in oklch, var(--color-fg) 24%, transparent);
	}

	.confirm:not(.floating) {
		position: fixed;
		top: 50%;
		left: 50%;
		z-index: 20;
		min-width: calc(var(--space-16) * 4);
		transform: translate(-50%, -50%);
	}

	.floating {
		position: fixed;
	}

	p {
		margin: 0;
		font-size: var(--text-sm);
		font-weight: var(--weight-strong);
	}

	.actions {
		display: flex;
		gap: var(--space-2);
	}

	button {
		min-height: var(--space-6);
		padding: 0 var(--space-2);
		border: var(--line) solid var(--color-border);
		border-radius: var(--radius-field);
		background: var(--color-surface);
		color: var(--color-fg);
		font-size: var(--text-xs);
		cursor: default;
	}

	.danger {
		border-color: var(--color-error);
		color: var(--color-error);
	}
</style>
