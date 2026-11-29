<script lang="ts">
	import { onDestroy } from 'svelte';
	import tokenCss from '#lib/styles/tokens.css?raw';
	import { colorTokens, contrast, tokens } from '$kit/tokens';
	import DesignBoard from '$components/design-board.svelte';
	import Select from '$components/Select.svelte';
	import { applyTheme } from '$kit/themes/apply.svelte.ts';
	import { applyCurrent, themeState, BUILT_IN } from '#lib/theme.svelte';

	let replayKey = $state(0);
	let preview = $state(BUILT_IN);
	const themeOptions = $derived([
		{ value: BUILT_IN, label: 'Ant Studio' },
		...themeState.index.themes.map((theme) => ({
			value: theme.id,
			label: theme.name,
			group: theme.variant === 'dark' ? 'Dark' : 'Light'
		}))
	]);

	onDestroy(() => applyCurrent(true));

	function previewTheme(value: string): void {
		preview = value;
		const theme = themeState.index.themes.find((item) => item.id === value) ?? null;
		applyTheme(theme, { instant: true });
		if (theme) document.documentElement.dataset.appearance = theme.variant;
	}

	const light = valuesIn(/:root\s*\{([\s\S]*?)\}/.exec(tokenCss)?.[1] ?? '');
	const dark = {
		...light,
		...valuesIn(/:root\[data-appearance='dark'\]\s*\{([\s\S]*?)\}/.exec(tokenCss)?.[1] ?? '')
	};
	const boards = [
		{ label: 'Light', values: light },
		{ label: 'Dark', values: dark }
	];
	const typeTokens = tokens.filter((token) => token.kind === 'size');
	const spaceTokens = tokens.filter((token) => token.kind === 'space');
	const radiusTokens = tokens.filter((token) => token.kind === 'radius');
	const lineTokens = tokens.filter((token) => token.kind === 'line');
	const shadowTokens = tokens.filter((token) => token.kind === 'shadow');
	const easingTokens = tokens.filter((token) => token.kind === 'easing');

	function valuesIn(block: string): Record<string, string> {
		const values: Record<string, string> = {};
		for (const match of block.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) {
			if (match[1] && match[2]) values[match[1]] = match[2].trim();
		}
		return values;
	}

	function styleFor(values: Record<string, string>): string {
		return Object.entries(values)
			.map(([name, value]) => `${name}: ${value}`)
			.join('; ');
	}

	function ratio(a: string | undefined, b: string | undefined): string {
		if (!a || !b) return '—';
		try {
			return contrast(a, b).toFixed(1);
		} catch {
			return '—';
		}
	}

	function replay(): void {
		replayKey += 1;
	}
</script>

<h1>Design</h1>
<div class="theme-bar">
	<Select label="Theme" value={preview} options={themeOptions} onchange={previewTheme} />
</div>

<div class="boards">
	{#each boards as board}
		<section class="board" style={styleFor(board.values)}>
			<h2>{board.label}</h2>
			<div class="swatches">
				{#each colorTokens as token}
					{@const value = board.values[token.name]}
					<div class="swatch">
						<span class="chip" style={`background: ${value ?? 'transparent'}`}></span>
						<span class="name">{token.name.replace('--color-', '')}</span>
						<span class="value">{value ?? '—'}</span>
						<span class="ratio">
							{ratio(value, board.values['--color-bg'])} / {ratio(
								value,
								board.values['--color-surface']
							)}
						</span>
					</div>
				{/each}
			</div>
		</section>
	{/each}
</div>

<section>
	<h2>Type</h2>
	{#each typeTokens as token}
		<div class="row">
			<span class="sample" style={`font-size: var(${token.name})`}>Aa</span>
			<span class="token">{token.name}</span>
			<span class="doc">{token.doc}</span>
		</div>
	{/each}
</section>

<section>
	<h2>Space</h2>
	{#each spaceTokens as token}
		<div class="row">
			<span class="space-bar" style={`width: var(${token.name})`}></span>
			<span class="token">{token.name}</span>
			<span class="doc">{token.doc}</span>
		</div>
	{/each}
</section>

<section>
	<h2>Shape</h2>
	{#each radiusTokens as token}
		<div class="row">
			<span class="radius-box" style={`border-radius: var(${token.name})`}></span>
			<span class="token">{token.name}</span>
			<span class="doc">{token.doc}</span>
		</div>
	{/each}
	{#each lineTokens as token}
		<div class="row">
			<span class="line-box" style={`border-width: var(${token.name})`}></span>
			<span class="token">{token.name}</span>
			<span class="doc">{token.doc}</span>
		</div>
	{/each}
	{#each shadowTokens as token}
		<div class="row">
			<span class="shadow-box" style={`box-shadow: var(${token.name})`}>Aa</span>
			<span class="token">{token.name}</span>
			<span class="doc">{token.doc}</span>
		</div>
	{/each}
</section>

<section>
	<h2>Motion</h2>
	<button class="button" onclick={replay}>Replay</button>
	{#key replayKey}
		{#each easingTokens as token}
			<div class="row">
				<span class="token">{token.name}</span>
				<span class="track">
					<span class="dot" style={`animation: travel var(--motion-normal) var(${token.name}) both`}
					></span>
				</span>
				<span class="doc">{token.doc}</span>
			</div>
		{/each}
	{/key}
</section>

<DesignBoard />

<style>
	h1 {
		margin: 0;
		font-size: var(--text-xl);
		line-height: var(--leading-tight);
		font-weight: var(--weight-strong);
	}

	h2 {
		margin: 0 0 var(--space-4);
		font-size: var(--text-lg);
		line-height: var(--leading-tight);
		font-weight: var(--weight-strong);
	}

	.theme-bar {
		max-width: calc(var(--space-16) * 6);
		margin: var(--space-4) 0 var(--space-6);
	}

	.boards {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(var(--panel-width), 1fr));
		gap: var(--space-6);
	}

	.board {
		margin-top: 0;
		padding: var(--space-6);
		background: var(--color-bg);
		color: var(--color-fg);
		border: var(--line) solid var(--color-border);
		border-radius: var(--radius-l);
	}

	.swatches {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(calc(var(--space-16) * 2.75), 1fr));
		gap: var(--space-2);
	}

	.swatch {
		display: grid;
		grid-template-columns: var(--space-6) 1fr auto;
		grid-template-areas:
			'chip name value'
			'chip name ratio';
		column-gap: var(--space-2);
		align-items: center;
		padding: var(--space-2) 0;
		border-bottom: var(--line) solid var(--color-border);
	}

	.chip {
		grid-area: chip;
		width: var(--space-6);
		height: var(--space-6);
		border: var(--line) solid var(--color-border);
		border-radius: var(--radius-s);
	}

	.name {
		grid-area: name;
		font-weight: var(--weight-strong);
	}

	.value,
	.ratio,
	.token,
	.doc {
		font-size: var(--text-xs);
		color: var(--color-fg-muted);
	}

	.value {
		grid-area: value;
		text-align: right;
	}

	.ratio {
		grid-area: ratio;
		text-align: right;
	}

	section {
		margin-top: var(--space-8);
		padding-top: var(--space-6);
		border-top: var(--line) solid var(--color-border);
	}

	.row {
		display: grid;
		grid-template-columns: calc(var(--space-12) * 2) calc(var(--space-16) * 2.2) 1fr;
		align-items: center;
		gap: var(--space-4);
		padding: var(--space-2) 0;
		border-bottom: var(--line) solid var(--color-border);
	}

	.sample {
		line-height: var(--leading-tight);
	}

	.space-bar {
		min-width: var(--space-1);
		height: var(--space-2);
		background: var(--color-fg-muted);
		border-radius: var(--radius-s);
	}

	.radius-box {
		width: calc(var(--space-12) + var(--space-2));
		height: calc(var(--space-6) + var(--space-1));
		border: var(--line) solid var(--color-fg-muted);
	}

	.line-box {
		width: calc(var(--space-12) + var(--space-2));
		height: 0;
		border-style: solid;
		border-color: var(--color-fg-muted);
	}

	.shadow-box {
		display: grid;
		place-items: center;
		width: calc(var(--space-12) + var(--space-2));
		height: calc(var(--space-6) + var(--space-1));
		background: var(--color-bg-inset);
		border-radius: var(--radius-s);
	}

	.button {
		margin-bottom: var(--space-4);
		padding: var(--space-2) var(--space-3);
		background: var(--color-surface);
		border: var(--line) solid var(--color-border);
		border-radius: var(--radius-field);
		cursor: default;
	}

	.button:hover {
		background: var(--color-hover);
	}

	.track {
		position: relative;
		display: block;
		width: 100%;
		height: var(--space-6);
	}

	.dot {
		position: absolute;
		top: 50%;
		left: 0;
		width: var(--space-3);
		height: var(--space-3);
		margin-top: calc(var(--space-3) / -2);
		background: var(--color-accent);
		border-radius: var(--radius-pill);
	}

	@keyframes travel {
		from {
			transform: translateX(0);
		}
		to {
			transform: translateX(calc(var(--space-16) * 3.5));
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.dot {
			animation: none;
		}
	}
</style>
