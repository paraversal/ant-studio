<script lang="ts">
	import { settings } from '#lib/state.svelte';
	import { applyCurrent, loadThemes, themeState, BUILT_IN } from '#lib/theme.svelte';
	import Select from '$components/Select.svelte';
	import Button from '$components/Button.svelte';
	import { showToast } from '$kit/ui/toasts.svelte.ts';
	import { api } from '#lib/ipc/api';
	import type { Appearance, ReducedMotion } from '#lib/ipc/bindings';

	function isAppearance(value: string): value is Appearance {
		return value === 'system' || value === 'light' || value === 'dark';
	}

	function isReduced(value: string): value is ReducedMotion {
		return value === 'system' || value === 'on' || value === 'off';
	}

	const themeOptions = $derived([
		{ value: 'system', label: 'System' },
		{ value: BUILT_IN, label: 'Ant Studio' },
		...themeState.index.themes.map((theme) => ({
			value: theme.id,
			label: theme.name,
			group: theme.variant === 'dark' ? 'Dark' : 'Light'
		}))
	]);
	const themeId = $derived(
		settings.theme !== 'system' &&
			settings.theme !== BUILT_IN &&
			themeState.index.themes.some((theme) => theme.id === settings.theme)
	);

	async function applyAll(): Promise<void> {
		if (!themeId) return;
		try {
			await api.themesApplyAll(settings.theme);
			await loadThemes(true);
			await settings.load();
			applyCurrent(true);
			showToast('Applied to all apps', { tone: 'done' });
		} catch (error) {
			showToast(error instanceof Error ? error.message : String(error), { tone: 'problem' });
		}
	}
</script>

<h1>Settings</h1>

<section>
	<h2>Display</h2>
	<Select
		label="Appearance"
		value={settings.appearance}
		options={[
			{ value: 'system', label: 'System' },
			{ value: 'light', label: 'Light' },
			{ value: 'dark', label: 'Dark' }
		]}
		onchange={(value) => {
			if (isAppearance(value)) void settings.setAppearance(value);
		}}
	/>
	<Select
		label="Reduced motion"
		value={settings.reducedMotion}
		options={[
			{ value: 'system', label: 'System' },
			{ value: 'on', label: 'On' },
			{ value: 'off', label: 'Off' }
		]}
		onchange={(value) => {
			if (isReduced(value)) void settings.setReducedMotion(value);
		}}
	/>
	<div class="theme-row">
		<Select
			label="Theme"
			value={settings.theme}
			options={themeOptions}
			onchange={(value) => void settings.setTheme(value)}
		/>
		{#if themeId}<Button onclick={() => void applyAll()}>Apply to all apps</Button>{/if}
	</div>
	{#if settings.error}
		<p class="form-error" role="alert">{settings.error}</p>
	{/if}
	{#if themeState.error}
		<p class="form-error" role="alert">{themeState.error}</p>
	{/if}
</section>

<style>
	h1 {
		margin: 0 0 var(--space-8);
		font-size: var(--text-xl);
		line-height: var(--leading-tight);
		font-weight: var(--weight-strong);
	}

	section {
		display: flex;
		flex-direction: column;
		gap: var(--space-5);
		max-width: calc(var(--space-16) * 6);
		padding-top: var(--space-6);
		border-top: var(--line) solid var(--color-rule);
	}

	.theme-row :global(.field) {
		flex: 1;
	}
	.theme-row {
		display: flex;
		align-items: end;
		gap: var(--space-3);
	}

	h2 {
		margin: 0;
		font-size: var(--text-lg);
		line-height: var(--leading-tight);
		font-weight: var(--weight-strong);
	}
</style>
