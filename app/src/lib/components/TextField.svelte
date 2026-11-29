<script lang="ts">
	import type { Snippet } from 'svelte';
	import Field from './Field.svelte';
	import { uid } from '$kit/ui/ids.ts';

	let {
		label,
		name,
		value,
		oncommit,
		oninput,
		live = false,
		required = false,
		placeholder,
		hint,
		disabled = false,
		autofocus = false,
		error = null
	}: {
		label?: string;
		name?: string;
		value: string;
		oncommit: (value: string) => void;
		oninput?: (value: string) => void;
		live?: boolean;
		required?: boolean;
		placeholder?: string;
		hint?: string | Snippet;
		disabled?: boolean;
		autofocus?: boolean;
		error?: string | null;
	} = $props();

	const id = uid('text');
	let text = $state('');
	let synced: string | undefined;
	$effect.pre(() => {
		if (value === synced) return;
		synced = value;
		text = value;
	});

	function commit(): void {
		if (required && !text.trim()) {
			text = value;
			return;
		}
		if (text !== value) oncommit(text);
	}

	function input(event: Event): void {
		text = (event.currentTarget as HTMLInputElement).value;
		if (live) {
			oninput?.(text);
			oncommit(text);
		}
	}
</script>

<Field {label} {id} {hint} {error}>
	<!-- svelte-ignore a11y_autofocus -->
	<input
		{id}
		{name}
		{placeholder}
		{disabled}
		{autofocus}
		class:error
		aria-invalid={!!error}
		aria-describedby={error ? `${id}-error` : undefined}
		value={text}
		oninput={input}
		onblur={commit}
		onkeydown={(event) => {
			// Not with a modifier: ⌘↵ is the screen's own shortcut.
			if (event.key === 'Enter' && !event.metaKey && !event.ctrlKey) {
				event.preventDefault();
				event.currentTarget.blur();
			} else if (event.key === 'Escape') {
				text = value;
				event.currentTarget.blur();
			}
		}}
	/>
</Field>

<style>
	input.error {
		border-color: var(--color-error);
	}
</style>
