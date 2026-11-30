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
	<span class="select-wrap">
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
							<option value={String(option.value)} disabled={option.disabled}>
								{option.label}
							</option>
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
	</span>
</Field>

<style>
	.select-wrap {
		position: relative;
		display: inline-flex;
		align-items: center;
		flex: 1;
		min-width: 0;
	}

	select {
		appearance: none;
		padding-right: calc(var(--space-6) + var(--space-2));
		cursor: default;
	}

	.chevron {
		position: absolute;
		right: var(--space-3);
		color: var(--color-fg-muted);
		font-size: var(--text-xs);
		line-height: 1;
		pointer-events: none;
	}
</style>
