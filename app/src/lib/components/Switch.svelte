<script lang="ts">
	let {
		checked,
		onchange,
		label,
		disabled = false
	}: {
		checked: boolean;
		onchange: (checked: boolean) => void;
		label: string;
		disabled?: boolean;
	} = $props();
</script>

<button
	type="button"
	role="switch"
	aria-checked={checked}
	{disabled}
	onclick={() => onchange(!checked)}
>
	<span class="track" class:on={checked} aria-hidden="true"><span class="thumb"></span></span>
	<span>{label}</span>
</button>

<style>
	button {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		padding: 0;
		border: none;
		background: none;
		color: var(--color-fg);
		font-size: var(--text-sm);
		cursor: default;
	}

	.track {
		display: flex;
		align-items: center;
		width: var(--space-8);
		height: var(--space-5);
		padding: var(--space-1);
		border: var(--line) solid var(--color-border);
		border-radius: var(--radius-pill);
		background: var(--color-bg-inset);
		transition: background-color var(--motion-quick) var(--ease-out);
	}

	.track.on {
		border-color: var(--color-accent);
		background: var(--color-accent);
	}

	.thumb {
		width: var(--space-3);
		height: var(--space-3);
		border-radius: var(--radius-pill);
		background: var(--color-surface);
		transition: transform var(--motion-quick) var(--ease-out);
	}

	.on .thumb {
		transform: translateX(var(--space-3));
	}

	button:disabled {
		opacity: 0.55;
	}
</style>
