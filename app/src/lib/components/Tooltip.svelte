<script lang="ts">
	import type { Snippet } from 'svelte';
	import { tick } from 'svelte';
	import { place, type Placement } from '$kit/ui/position.ts';
	import { uid } from '$kit/ui/ids.ts';

	let {
		label,
		children,
		delay = 400,
		placement = 'bottom-start'
	}: {
		label: string;
		children: Snippet;
		delay?: number;
		placement?: Placement;
	} = $props();

	const id = uid('tooltip');
	let anchor: HTMLSpanElement;
	let tooltip = $state<HTMLSpanElement>();
	let open = $state(false);
	let position = $state({ left: 0, top: 0 });
	let timer: ReturnType<typeof setTimeout> | undefined;

	function show(): void {
		clearTimeout(timer);
		timer = setTimeout(() => (open = true), delay);
	}

	/** Keyboard focus shows it at once; a click that moves focus doesn't. */
	function focus(event: FocusEvent): void {
		if (!(event.target instanceof Element) || !event.target.matches(':focus-visible')) return;
		clearTimeout(timer);
		open = true;
	}

	function hide(): void {
		clearTimeout(timer);
		open = false;
	}

	// The description belongs on the control; a wrapper's is never read out.
	$effect(() => {
		if (!open) return;
		const control = anchor.querySelector(
			'a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"])'
		);
		const before = control?.getAttribute('aria-describedby') ?? null;
		control?.setAttribute('aria-describedby', before ? `${before} ${id}` : id);
		return () => {
			if (before) control?.setAttribute('aria-describedby', before);
			else control?.removeAttribute('aria-describedby');
		};
	});

	$effect(() => () => clearTimeout(timer));

	$effect(() => {
		const anchorElement = anchor;
		const tooltipElement = tooltip;
		if (!open || !anchorElement || !tooltipElement) return;
		void tick().then(() => {
			const point = place(anchorElement, tooltipElement, { placement, gap: 6 });
			position = { left: point.left, top: point.top };
		});
	});
</script>

<span
	bind:this={anchor}
	class="anchor"
	role="presentation"
	onmouseenter={show}
	onmouseleave={hide}
	onfocusin={focus}
	onfocusout={hide}
>
	{@render children()}
</span>

{#if open}
	<span
		bind:this={tooltip}
		{id}
		class="tooltip"
		role="tooltip"
		style:left={`${position.left}px`}
		style:top={`${position.top}px`}
	>
		{label}
	</span>
{/if}

<style>
	.anchor {
		display: inline-flex;
	}

	.tooltip {
		position: fixed;
		z-index: 50;
		max-width: calc(var(--space-16) * 4);
		padding: var(--space-1) var(--space-2);
		border: var(--line) solid var(--color-border);
		border-radius: var(--radius-s);
		background: var(--color-surface-raised);
		color: var(--color-fg);
		font-size: var(--text-xs);
		line-height: var(--leading-body);
		pointer-events: none;
	}
</style>
