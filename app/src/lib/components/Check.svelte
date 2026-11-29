<script lang="ts">
	import Check from '$kit/motion/Check.svelte';

	let {
		checked,
		onchange,
		label,
		round = false,
		disabled = false
	}: {
		checked: boolean;
		onchange: (checked: boolean) => void;
		label?: string;
		round?: boolean;
		disabled?: boolean;
	} = $props();
</script>

<button
	type="button"
	role="checkbox"
	aria-checked={checked}
	aria-label={label}
	{disabled}
	class:round
	onclick={() => onchange(!checked)}
>
	<span class="box" class:checked aria-hidden="true">
		{#if checked}<Check size={12} level="regular" />{/if}
	</span>
	{#if label}<span class="label">{label}</span>{/if}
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

	.box {
		display: inline-grid;
		place-items: center;
		width: var(--space-4);
		height: var(--space-4);
		border: var(--line) solid var(--color-border);
		border-radius: var(--radius-s);
		background: var(--color-field);
		color: var(--color-on-accent);
	}

	.box.checked {
		border-color: var(--color-accent);
		background: var(--color-accent);
	}

	.round .box {
		border-radius: var(--radius-pill);
	}

	button:disabled {
		opacity: 0.55;
	}
</style>
