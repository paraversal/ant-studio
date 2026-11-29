<script lang="ts" generics="V extends string | number">
	import Field from './Field.svelte';
	import { uid } from '$kit/ui/ids.ts';

	let {
		label,
		name,
		value,
		options,
		onchange,
		hint,
		disabled = false
	}: {
		label?: string;
		name?: string;
		value: V;
		options: { value: V; label: string; group?: string; disabled?: boolean }[];
		onchange: (value: V) => void;
		hint?: string;
		disabled?: boolean;
	} = $props();

	const id = uid('select');
	const groups = $derived(
		[...new Set(options.map((option) => option.group ?? ''))].map((group) => ({
			group,
			options: options.filter((option) => (option.group ?? '') === group)
		}))
	);
</script>

<Field {label} {id} {hint}>
	<select
		{id}
		{disabled}
		aria-label={name}
		value={String(value)}
		onchange={(event) => {
			const picked = options.find((option) => String(option.value) === event.currentTarget.value);
			if (picked) onchange(picked.value);
		}}
	>
		{#each groups as group (group.group)}
			{#if group.group}
				<optgroup label={group.group}>
					{#each group.options as option (option.value)}
						<option value={String(option.value)} disabled={option.disabled}>{option.label}</option>
					{/each}
				</optgroup>
			{:else}
				{#each group.options as option (option.value)}
					<option value={String(option.value)} disabled={option.disabled}>{option.label}</option>
				{/each}
			{/if}
		{/each}
	</select>
	<span class="chevron" aria-hidden="true">▾</span>
</Field>

<style>
	select {
		appearance: none;
		cursor: default;
	}

	.chevron {
		margin-left: calc(-1 * var(--space-6));
		padding-right: var(--space-2);
		color: var(--color-fg-muted);
		pointer-events: none;
	}
</style>
