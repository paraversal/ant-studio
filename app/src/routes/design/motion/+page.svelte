<script lang="ts">
	import { page, panelIn, rowIn, rowOut, pop, press, confetti } from '$kit/motion/effects.ts';
	import type { Level } from '$kit/motion/mode.svelte.ts';
	import type { Strength } from '$kit/motion/define.ts';
	import MotionTrial from '$kit/motion/MotionTrial.svelte';
	import Rolling from '$kit/motion/Rolling.svelte';
	import { MOTION } from '#lib/motion/choices';

	let numberValue = $state(12);
</script>

{#snippet pageDemo(strength: Strength)}
	<div class="demo-box" in:page={{ level: strength as Level }}>A page arrives</div>
{/snippet}

{#snippet panelDemo(strength: Strength)}
	<div class="demo-panel" in:panelIn={{ level: strength as Level }}>A panel takes its room</div>
{/snippet}

{#snippet pressDemo(strength: Strength)}
	<button class="demo-button" use:press={() => strength as Level}>Press me</button>
{/snippet}

{#snippet segmentedDemo(strength: Strength)}
	<div class="demo-box" in:pop={{ level: strength as Level }}>The active segment moves</div>
{/snippet}

{#snippet numberDemo(strength: Strength)}
	<div class="demo-number">
		<Rolling value={numberValue} level={strength as Level} />
		<button class="demo-button" onclick={() => (numberValue += 1)}>+1</button>
	</div>
{/snippet}

{#snippet fieldErrorDemo(strength: Strength)}
	<label class="demo-field">
		Amount
		<input value="12,3,4" aria-label="Invalid amount" />
		<span class="demo-error" in:pop={{ level: strength as Level }}>One decimal mark.</span>
	</label>
{/snippet}

{#snippet toastDemo(strength: Strength)}
	<div class="demo-toast" in:pop={{ level: strength as Level }}>Saved</div>
{/snippet}

{#snippet rowInDemo(strength: Strength)}
	<div class="demo-row" in:rowIn={{ level: strength as Level }}>A new row</div>
{/snippet}

{#snippet rowOutDemo(strength: Strength)}
	<div class="demo-row" out:rowOut={{ level: strength as Level }}>A row leaving</div>
{/snippet}

{#snippet filterDemo(strength: Strength)}
	<div class="demo-box" in:pop={{ level: strength as Level }}>Three results</div>
{/snippet}

{#snippet bigDemo(strength: Strength)}
	<button
		class="demo-button"
		onclick={(event) =>
			confetti({
				level: strength as Level,
				from: event.currentTarget instanceof Element ? event.currentTarget : undefined
			})}
	>
		Celebrate
	</button>
{/snippet}

<MotionTrial
	motion={MOTION}
	demos={{
		page: pageDemo,
		panel: panelDemo,
		press: pressDemo,
		segmented: segmentedDemo,
		number: numberDemo,
		fieldError: fieldErrorDemo,
		toast: toastDemo,
		rowIn: rowInDemo,
		rowOut: rowOutDemo,
		filter: filterDemo,
		big: bigDemo
	}}
/>

<style>
	.demo-box,
	.demo-panel,
	.demo-toast,
	.demo-row {
		padding: var(--space-3);
		border: var(--line) solid var(--color-border);
		border-radius: var(--radius-m);
		background: var(--color-surface);
		font-size: var(--text-sm);
	}

	.demo-panel {
		width: 100%;
		border: var(--line) solid var(--color-border);
	}

	.demo-number {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		font-size: var(--text-lg);
	}

	.demo-button {
		min-height: var(--space-8);
		padding: 0 var(--space-3);
		border: var(--line) solid var(--color-border);
		border-radius: var(--radius-field);
		background: var(--color-surface);
		color: var(--color-fg);
		cursor: default;
	}

	.demo-field {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
		font-size: var(--text-xs);
		color: var(--color-fg-muted);
	}

	.demo-error {
		color: var(--color-error);
		font-size: var(--text-xs);
	}
</style>
