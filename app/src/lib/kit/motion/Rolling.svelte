<!-- kit:motion@1.0.1 — library file, do not edit. Update with: kit update motion -->
<script lang="ts">
	import { untrack } from 'svelte';
	import { level as appLevel, type Level } from './mode.svelte.ts';
	import { ms } from './easing.ts';
	import { tween as tweenNumber } from './effects.ts';

	let {
		value,
		mode = 'roll',
		format = (n: number) => String(n),
		level: forced,
		duration,
		label
	}: {
		value: number;
		mode?: 'roll' | 'count';
		format?: (value: number) => string;
		level?: Level;
		duration?: number;
		label?: string;
	} = $props();

	let shown = $state(untrack(() => value));
	let spans: (HTMLElement | undefined)[] = [];
	let previous = '';
	let cancel: (() => void) | null = null;

	const text = $derived(format(shown));
	const finalText = $derived(format(value));
	const accessible = $derived(label ?? finalText);

	$effect(() => {
		const next = value;
		const motionLevel = forced ?? appLevel('number');
		const from = untrack(() => shown);
		cancel?.();
		if (motionLevel === 'off' || mode === 'roll') {
			shown = next;
			return;
		}
		if (from === next) return;
		cancel = tweenNumber(from, next, duration ?? ms('motion-normal'), (frame) => {
			shown = frame;
		});
		return () => cancel?.();
	});

	$effect(() => {
		const now = text;
		if (!previous) {
			previous = now;
			return;
		}
		if (now === previous) return;
		const before = [...previous];
		previous = now;
		if (mode === 'count' || untrack(() => forced ?? appLevel('number')) === 'off') return;
		const current = [...now];
		current.forEach((character, index) => {
			if (before[index] === character) return;
			const element = spans[index];
			if (!element || typeof element.animate !== 'function') return;
			const direction = Number(character) >= Number(before[index] ?? character) ? 1 : -1;
			element.animate(
				[
					{ transform: `translateY(${direction * 0.8}em)`, opacity: 0 },
					{ transform: 'none', opacity: 1 }
				],
				{ duration: duration ?? ms('motion-quick'), easing: 'ease-out' }
			);
		});
	});
</script>

<span class="rolling" aria-label={accessible}>
	{#each [...text] as character, index (index)}
		<span bind:this={spans[index]} aria-hidden="true">{character}</span>
	{/each}
</span>

<style>
	.rolling {
		display: inline-flex;
		white-space: pre;
		font-variant-numeric: tabular-nums;
		line-height: var(--leading-tight, 1.2);
	}

	.rolling > span {
		display: inline-block;
	}
</style>
