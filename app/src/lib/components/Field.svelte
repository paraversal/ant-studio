<script lang="ts">
	import type { Snippet } from 'svelte';
	import { level } from '$kit/motion/mode.svelte.ts';
	import { shake } from '$kit/motion/effects.ts';
	import { uid } from '$kit/ui/ids.ts';

	let {
		label,
		hint,
		error = null,
		children,
		id = uid('field'),
		class: className = ''
	}: {
		label?: string;
		hint?: string | Snippet;
		error?: string | null;
		children: Snippet;
		id?: string;
		class?: string;
	} = $props();

	let root: HTMLDivElement;
	let previous = '';
	$effect(() => {
		if (error && error !== previous) shake(root, level('fieldError'));
		previous = error ?? '';
	});
</script>

<div class="field {className}" bind:this={root}>
	{#if label}
		<label class="label" for={id}>{label}</label>
	{/if}
	<div class="control">{@render children()}</div>
	{#if error}
		<p class="error" id={`${id}-error`} role="alert">{error}</p>
	{:else if hint}
		<p class="hint" id={`${id}-hint`}>
			{#if typeof hint === 'string'}{hint}{:else}{@render hint()}{/if}
		</p>
	{/if}
</div>

<style>
	.field {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
		min-width: 0;
	}

	.label {
		font-size: var(--text-xs);
		color: var(--color-fg-muted);
	}

	.control {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		min-width: 0;
	}

	.hint,
	.error {
		margin: 0;
		font-size: var(--text-xs);
		line-height: var(--leading-body);
	}

	.hint {
		color: var(--color-fg-muted);
	}

	.error {
		color: var(--color-error);
	}
</style>
