<script lang="ts">
	import { untrack } from 'svelte';
	import { parseAmount, parseInteger } from '$kit/format/parse.ts';
	import { currencyDigits, money } from '$kit/format/money.ts';
	import { level } from '$kit/motion/mode.svelte.ts';
	import { shake } from '$kit/motion/effects.ts';
	import Field from './Field.svelte';
	import { uid } from '$kit/ui/ids.ts';

	let {
		label,
		name,
		value,
		oncommit,
		locale = 'en-US',
		currency = 'EUR',
		integer = false,
		allowNegative = false,
		preview = true,
		disabled = false,
		hint,
		formatValue
	}: {
		label?: string;
		name?: string;
		value: number | null;
		oncommit: (value: number | null) => void;
		locale?: string;
		currency?: string;
		integer?: boolean;
		allowNegative?: boolean;
		preview?: boolean;
		disabled?: boolean;
		hint?: string;
		formatValue?: (value: number) => string;
	} = $props();

	const id = uid('number');
	let input: HTMLInputElement;
	let text = $state('');
	let synced: string | undefined;
	const show = (next: number): string =>
		formatValue
			? formatValue(next)
			: integer
				? new Intl.NumberFormat(locale).format(next)
				: money(next, { currency, locale });

	$effect.pre(() => {
		const key = `${value}`;
		if (key === synced) return;
		synced = key;
		const next = untrack(() => value);
		text = next === null ? '' : show(next);
	});

	const parsed = $derived.by(() => {
		const raw = text.trim();
		if (!raw) return { value: null, ambiguous: false, error: null };
		const result = integer
			? parseInteger(raw, locale)
			: parseAmount(raw, locale, { digits: currencyDigits(currency) });
		if (!allowNegative && result.value !== null && result.value < 0) {
			return { value: null, ambiguous: false, error: 'Use zero or more.' };
		}
		return result;
	});

	function commit(): void {
		if (parsed.error) {
			shake(input, level('fieldError'));
			return;
		}
		if (parsed.value === value) {
			text = parsed.value === null ? '' : show(parsed.value);
			return;
		}
		oncommit(parsed.value);
	}
</script>

<Field {label} {id} {hint} error={parsed.error}>
	<!-- svelte-ignore a11y_autofocus -->
	<input
		bind:this={input}
		{id}
		{name}
		{disabled}
		type="text"
		inputmode="decimal"
		placeholder={show(0)}
		aria-label={label ? undefined : name}
		aria-invalid={!!parsed.error}
		aria-describedby={parsed.error ? `${id}-error` : undefined}
		bind:value={text}
		onblur={commit}
		onkeydown={(event) => {
			// Not with a modifier: ⌘↵ is the screen's own shortcut.
			if (event.key === 'Enter' && !event.metaKey && !event.ctrlKey) {
				event.preventDefault();
				event.currentTarget.blur();
			}
		}}
	/>
	{#if preview && !parsed.error && parsed.value !== null && text.trim() !== show(parsed.value)}
		<span class="preview" class:ambiguous={parsed.ambiguous}>= {show(parsed.value)}</span>
	{/if}
</Field>

<style>
	input {
		font-variant-numeric: tabular-nums;
	}

	.preview {
		flex: none;
		font-size: var(--text-xs);
		color: var(--color-fg-muted);
		white-space: nowrap;
	}

	.ambiguous {
		color: var(--color-warning);
	}
</style>
