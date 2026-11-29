<script lang="ts">
	import { flushSync } from 'svelte';
	import Kbd from './Kbd.svelte';
	import { uid } from '$kit/ui/ids.ts';

	type Command = {
		id: string;
		label: string;
		group?: string;
		keywords?: string[];
		shortcut?: string;
		run: () => void;
	};

	let {
		open = $bindable(false),
		commands,
		placeholder = 'Type a command…',
		label = 'Command palette'
	}: { open?: boolean; commands: Command[]; placeholder?: string; label?: string } = $props();

	let query = $state('');
	let active = $state(0);
	let input = $state<HTMLInputElement>();

	const normal = (value: string): string =>
		value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

	/** Higher is better; 0 is no match. The last resort is the letters in order, as in `gti`. */
	function score(text: string, term: string): number {
		if (text.startsWith(term)) return 4;
		if (text.includes(` ${term}`)) return 3;
		if (text.includes(term)) return 2;
		let from = 0;
		for (const letter of term.replace(/\s+/g, '')) {
			const at = text.indexOf(letter, from);
			if (at < 0) return 0;
			from = at + letter.length;
		}
		return 1;
	}

	const filtered = $derived.by(() => {
		const term = normal(query.trim());
		if (!term) return commands;
		return commands
			.map((command) => ({
				command,
				score: Math.max(
					...[command.label, ...(command.keywords ?? [])].map((text) => score(normal(text), term))
				)
			}))
			.filter((item) => item.score > 0)
			.sort((a, b) => b.score - a.score)
			.map((item) => item.command);
	});

	const groups = $derived.by(() => {
		const result: { name: string; commands: Command[] }[] = [];
		for (const command of filtered) {
			const name = command.group ?? 'Commands';
			const known = result.find((group) => group.name === name);
			if (known) known.commands.push(command);
			else result.push({ name, commands: [command] });
		}
		return result;
	});

	$effect(() => {
		if (!open) {
			query = '';
			active = 0;
			return;
		}
		const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
		queueMicrotask(() => input?.focus());
		return () => previous?.focus();
	});

	/** The commands in the order they are on screen, which is what the arrow keys walk. */
	const flat = $derived(groups.flatMap((group) => group.commands));
	const id = uid('palette');
	const optionId = (index: number): string => `${id}-${index}`;

	$effect(() => {
		if (!open) return;
		document.getElementById(optionId(active))?.scrollIntoView?.({ block: 'nearest' });
	});

	function choose(command: Command | undefined): void {
		if (!command) return;
		open = false;
		// Let the palette give focus back first, so a command can move it.
		flushSync();
		command.run();
	}

	function keydown(event: KeyboardEvent): void {
		if (event.key === 'Escape') {
			event.preventDefault();
			open = false;
		} else if (event.key === 'ArrowDown') {
			event.preventDefault();
			active = Math.max(0, Math.min(active + 1, flat.length - 1));
		} else if (event.key === 'ArrowUp') {
			event.preventDefault();
			active = Math.max(active - 1, 0);
		} else if (event.key === 'Enter') {
			event.preventDefault();
			choose(flat[active]);
		}
	}
</script>

{#if open}
	<div
		class="scrim"
		role="presentation"
		onmousedown={(event) => event.target === event.currentTarget && (open = false)}
	>
		<div class="palette" role="dialog" aria-modal="true" aria-label={label}>
			<input
				bind:this={input}
				bind:value={query}
				{placeholder}
				role="combobox"
				aria-label="Search commands"
				aria-expanded="true"
				aria-autocomplete="list"
				aria-controls="{id}-list"
				aria-activedescendant={flat.length > 0 ? optionId(active) : undefined}
				oninput={() => (active = 0)}
				onkeydown={keydown}
			/>
			<div id="{id}-list" class="rows" role="listbox" aria-label="Commands">
				{#each groups as group (group.name)}
					<div class="group">{group.name}</div>
					{#each group.commands as command (command.id)}
						{@const index = flat.indexOf(command)}
						<button
							type="button"
							role="option"
							id={optionId(index)}
							tabindex="-1"
							aria-selected={index === active}
							class:active={index === active}
							onmousemove={() => (active = index)}
							onclick={() => choose(command)}
						>
							<span>{command.label}</span>
							{#if command.shortcut}<Kbd spec={command.shortcut} />{/if}
						</button>
					{/each}
				{/each}
				{#if flat.length === 0}<p class="empty">No matching commands.</p>{/if}
			</div>
		</div>
	</div>
{/if}

<style>
	.scrim {
		position: fixed;
		inset: 0;
		z-index: 40;
		display: flex;
		justify-content: center;
		align-items: flex-start;
		padding-top: 12vh;
		background: color-mix(in oklch, var(--color-fg) 18%, transparent);
	}

	.palette {
		width: min(560px, calc(100vw - var(--space-8)));
		overflow: hidden;
		border: var(--line) solid var(--color-border);
		border-radius: var(--radius-l);
		background: var(--color-surface);
		color: var(--color-fg);
	}

	input {
		width: 100%;
		padding: var(--space-3) var(--space-4);
		border: none;
		border-bottom: var(--line) solid var(--color-border);
		border-radius: 0;
		background: none;
		color: var(--color-fg);
		font-size: var(--text-md);
	}

	.rows {
		max-height: 50vh;
		overflow: auto;
		padding: var(--space-1);
	}

	.group {
		padding: var(--space-2) var(--space-3) var(--space-1);
		color: var(--color-fg-muted);
		font-size: var(--text-xs);
	}

	button {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
		width: 100%;
		min-height: var(--space-8);
		padding: 0 var(--space-3);
		border: none;
		border-radius: var(--radius-s);
		background: none;
		color: var(--color-fg);
		font-size: var(--text-sm);
		text-align: left;
		cursor: default;
	}

	button.active,
	button:hover {
		background: var(--color-selection);
	}

	.empty {
		margin: 0;
		padding: var(--space-4);
		color: var(--color-fg-muted);
	}
</style>
