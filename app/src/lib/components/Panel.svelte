<script lang="ts">
	import type { Snippet } from 'svelte';
	import { level } from '$kit/motion/mode.svelte.ts';
	import { panelIn } from '$kit/motion/effects.ts';
	import Kbd from './Kbd.svelte';

	let {
		title,
		onclose,
		children,
		footer,
		shortcut,
		label = 'Detail'
	}: {
		title: string;
		onclose: () => void;
		children: Snippet;
		footer?: Snippet;
		shortcut?: string;
		label?: string;
	} = $props();
</script>

<svelte:window
	onkeydown={(event) => {
		if (
			event.key !== 'Escape' ||
			event.defaultPrevented ||
			document.querySelector('dialog[open], [role=alertdialog]')
		)
			return;
		event.preventDefault();
		onclose();
	}}
/>

<aside class="panel" aria-label={label} in:panelIn={{ level: level('panel') }}>
	<header>
		<h2>{title}</h2>
		<button type="button" class="close" aria-label="Close" onclick={onclose}>×</button>
	</header>
	<div class="body">{@render children()}</div>
	{#if footer || shortcut}
		<footer>
			{#if footer}{@render footer()}{/if}
			{#if shortcut}<span class="shortcut">Save <Kbd spec={shortcut} /></span>{/if}
		</footer>
	{/if}
</aside>

<style>
	.panel {
		display: flex;
		flex-direction: column;
		flex: none;
		width: var(--panel-width);
		height: 100%;
		max-height: 100vh;
		overflow: hidden;
		background: var(--color-surface);
		border-left: var(--line) solid var(--color-rule);
	}

	header {
		padding: var(--space-4) var(--space-5);
		border-bottom: var(--line) solid var(--color-rule);
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
	}

	h2 {
		margin: 0;
		font-size: var(--text-lg);
		font-weight: var(--weight-strong);
		line-height: var(--leading-tight);
	}

	.close {
		display: grid;
		place-items: center;
		width: var(--space-6);
		height: var(--space-6);
		padding: 0;
		border: none;
		border-radius: var(--radius-field);
		background: none;
		color: var(--color-fg-muted);
		font-size: var(--text-lg);
		cursor: default;
	}

	.close:hover {
		background: var(--color-hover);
		color: var(--color-fg);
	}

	.body {
		min-height: 0;
		overflow: auto;
		padding: var(--space-4) var(--space-5);
		display: flex;
		flex-direction: column;
		gap: var(--space-4);
		flex: 1;
	}

	footer {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		padding: var(--space-3) var(--space-5);
		border-top: var(--line) solid var(--color-rule);
	}

	.shortcut {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
		margin-left: auto;
		color: var(--color-fg-muted);
		font-size: var(--text-xs);
	}
</style>
