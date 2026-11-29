<script lang="ts">
	import Field from './Field.svelte';
	import { uid } from '$kit/ui/ids.ts';

	let {
		label,
		value,
		oninput,
		onclear,
		placeholder = 'Search',
		disabled = false
	}: {
		label?: string;
		value: string;
		oninput: (value: string) => void;
		onclear?: () => void;
		placeholder?: string;
		disabled?: boolean;
	} = $props();

	const id = uid('search');
	let input: HTMLInputElement;
</script>

<Field {label} {id}>
	<!-- svelte-ignore a11y_autofocus -->
	<input
		bind:this={input}
		{id}
		{placeholder}
		{disabled}
		aria-label={label ?? placeholder}
		type="search"
		{value}
		oninput={(event) => oninput(event.currentTarget.value)}
		onkeydown={(event) => {
			if (event.key === 'Escape') {
				event.preventDefault();
				oninput('');
				onclear?.();
			}
		}}
	/>
	{#if value}
		<button
			type="button"
			class="clear"
			aria-label="Clear search"
			onclick={() => {
				oninput('');
				onclear?.();
				input.focus();
			}}
		>
			×
		</button>
	{/if}
</Field>

<style>
	.clear {
		margin-left: calc(-1 * var(--space-6));
		padding: 0 var(--space-2);
		border: none;
		background: none;
		color: var(--color-fg-muted);
		font-size: var(--text-md);
		cursor: default;
	}

	input {
		padding-left: var(--space-3);
		padding-right: var(--space-6);
	}

	input::-webkit-search-cancel-button {
		appearance: none;
	}
</style>
