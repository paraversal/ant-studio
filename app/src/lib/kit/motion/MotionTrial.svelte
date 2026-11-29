<!-- kit:motion@1.0.1 — library file, do not edit. Update with: kit update motion -->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { MotionChoices, Strength } from './define.ts';

	let {
		motion,
		demos,
		title = 'Motion'
	}: {
		motion: MotionChoices;
		demos: Record<string, Snippet<[Strength]>>;
		title?: string;
	} = $props();

	let plays = $state<Record<string, number>>({});
	const labels: Record<Strength, string> = {
		regular: 'Regular',
		playful: 'Playful',
		big: 'Big',
		skip: 'Skip'
	};

	function replay(key: string): void {
		plays[key] = (plays[key] ?? 0) + 1;
	}

	function replayAll(name: string, strengths: readonly Strength[]): void {
		for (const strength of strengths) replay(`${name}-${strength}`);
	}
</script>

<div class="trial">
	<h1>{title}</h1>
	{#each motion.order as name (name)}
		{@const idea = motion.ideas[name]!}
		{@const demo = demos[name]}
		<section>
			<header>
				<div class="idea">
					<strong>{idea.code}</strong>
					<span>{idea.label}</span>
				</div>
				<button type="button" class="replay" onclick={() => replayAll(name, idea.strengths)}>
					Replay
				</button>
			</header>
			<div class="cells">
				{#each idea.strengths as strength (strength)}
					{@const key = `${name}-${strength}`}
					<div class="cell" class:chosen={idea.full === strength}>
						<div class="cell-head">
							<span>{labels[strength]}</span>
							{#if idea.full === strength}<span class="badge">full</span>{/if}
							{#if idea.reduced === strength}<span class="badge reduced">reduced</span>{/if}
							<button
								type="button"
								class="replay icon"
								aria-label={`Replay ${idea.label}, ${labels[strength]}`}
								onclick={() => replay(key)}
							>
								▶
							</button>
						</div>
						{#key plays[key] ?? 0}
							<div class="demo">
								{#if demo}{@render demo(strength)}{/if}
							</div>
						{/key}
					</div>
				{/each}
			</div>
		</section>
	{/each}
</div>

<style>
	.trial {
		padding: var(--space-8);
		color: var(--color-fg);
	}

	h1 {
		margin: 0 0 var(--space-6);
		font-size: var(--text-xl);
		font-weight: var(--weight-strong);
		line-height: var(--leading-tight);
	}

	section {
		padding: var(--space-6) 0;
		border-top: var(--line) solid var(--color-border);
	}

	header,
	.cell-head {
		display: flex;
		align-items: center;
		gap: var(--space-2);
	}

	.idea {
		display: flex;
		align-items: baseline;
		gap: var(--space-2);
		flex: 1;
	}

	.idea strong {
		font-variant-numeric: tabular-nums;
	}

	header > .replay {
		margin-left: auto;
	}

	.cells {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
		gap: var(--space-3);
		margin-top: var(--space-3);
	}

	.cell {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
		padding: var(--space-3);
		border: var(--line) solid var(--color-border);
		border-radius: var(--radius-m);
		background: var(--color-surface);
	}

	.cell.chosen {
		border-color: var(--color-accent);
	}

	.cell-head {
		font-size: var(--text-xs);
		color: var(--color-fg-muted);
	}

	.cell-head .replay {
		margin-left: auto;
	}

	.badge {
		padding: 0 var(--space-2);
		border-radius: var(--radius-pill);
		background: var(--color-accent);
		color: var(--color-on-accent);
	}

	.badge.reduced {
		background: var(--color-bg-inset);
		color: var(--color-fg-muted);
	}

	.replay {
		padding: var(--space-1) var(--space-2);
		border: var(--line) solid var(--color-border);
		border-radius: var(--radius-field);
		background: var(--color-surface);
		color: inherit;
		font: inherit;
		font-size: var(--text-xs);
		cursor: default;
	}

	.replay:hover {
		background: var(--color-surface-raised);
	}

	.replay.icon {
		padding: 0 var(--space-2);
	}

	.demo {
		min-height: var(--space-8);
	}
</style>
