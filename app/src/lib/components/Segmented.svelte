<script lang="ts" generics="V extends string">
	import { tick } from 'svelte';
	import { level } from '$kit/motion/mode.svelte.ts';
	import { travel } from '$kit/motion/effects.ts';

	let {
		options,
		value = $bindable(),
		label,
		onchange,
		variant = 'segmented'
	}: {
		options: { value: V; label: string }[];
		value: V;
		label?: string;
		onchange?: (value: V) => void;
		variant?: 'segmented' | 'tabs';
	} = $props();

	let track: HTMLDivElement;
	let pill: HTMLSpanElement;
	let box = $state<{ left: number; width: number }>({ left: 0, width: 0 });

	function measure(): void {
		const active = track?.querySelector<HTMLElement>('[aria-checked="true"]');
		if (!active) return;
		box = { left: active.offsetLeft, width: active.offsetWidth };
	}

	$effect(() => {
		void value;
		void options.map((option) => option.label).join();
		const before = pill?.getBoundingClientRect();
		measure();
		void tick().then(() => {
			if (before && pill) travel(pill, before, pill.getBoundingClientRect(), level('segmented'));
		});
	});

	function select(next: V): void {
		if (next === value) return;
		value = next;
		onchange?.(next);
	}

	function keydown(event: KeyboardEvent): void {
		if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
		event.preventDefault();
		const index = options.findIndex((option) => option.value === value);
		const direction = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : -1;
		const next = options[(index + direction + options.length) % options.length];
		if (!next) return;
		select(next.value);
		const button = track?.querySelectorAll<HTMLButtonElement>('button')[options.indexOf(next)];
		button?.focus();
	}
</script>

<div
	class="track"
	class:tabs={variant === 'tabs'}
	role="radiogroup"
	tabindex="-1"
	aria-label={label}
	bind:this={track}
	onkeydown={keydown}
>
	<span
		class="pill"
		bind:this={pill}
		style:left="{box.left}px"
		style:width="{box.width}px"
		style:opacity={box.width ? 1 : 0}
	></span>
	{#each options as option (option.value)}
		<button
			type="button"
			role="radio"
			aria-checked={option.value === value}
			tabindex={option.value === value ? 0 : -1}
			class:active={option.value === value}
			onclick={() => select(option.value)}
		>
			{option.label}
		</button>
	{/each}
</div>

<style>
	.track {
		position: relative;
		display: inline-flex;
		flex: none;
		isolation: isolate;
		gap: var(--space-1);
		padding: var(--space-1);
		border-radius: var(--radius-m);
		background: var(--color-bg-inset);
	}

	.pill {
		position: absolute;
		top: var(--space-1);
		bottom: var(--space-1);
		z-index: -1;
		border-radius: var(--radius-field);
		background: var(--color-surface);
		border: var(--line) solid var(--color-rule);
		transform-origin: left center;
		pointer-events: none;
	}

	button {
		position: relative;
		z-index: 1;
		min-height: var(--space-6);
		padding: 0 var(--space-2);
		border: none;
		border-radius: var(--radius-field);
		background: none;
		color: var(--color-fg-muted);
		font-size: var(--text-sm);
		white-space: nowrap;
		cursor: default;
	}

	.active {
		color: var(--color-fg);
		font-weight: var(--weight-strong);
	}

	.track.tabs {
		display: flex;
		width: 100%;
		padding: 0 0 var(--space-2);
		border-bottom: var(--line) solid var(--color-rule);
		border-radius: 0;
		background: none;
	}

	.tabs .pill {
		top: 0;
		bottom: var(--space-2);
		border-radius: var(--radius-field);
		background: var(--color-selection);
		border: var(--line) solid var(--color-rule);
	}

	.tabs button {
		flex: 1;
		min-height: var(--space-8);
		border-radius: var(--radius-field);
	}

	.tabs .active {
		color: var(--color-fg);
		background: none;
	}
</style>
