<script lang="ts">
	import { onMount } from 'svelte';
	import { settings } from '#lib/state.svelte';
	import { applyCurrent, loadThemes, themeState, BUILT_IN } from '#lib/theme.svelte';
	import { auditStamp, auditTooltip } from '#lib/graph/time';
	import Select from '$components/Select.svelte';
	import Button from '$components/Button.svelte';
	import { showToast } from '$kit/ui/toasts.svelte.ts';
	import { api } from '#lib/ipc/api';
	import type { Appearance, BackupsInfoDto, ReducedMotion } from '#lib/ipc/bindings';

	let backups = $state<BackupsInfoDto | null>(null);
	let backupsError = $state<string | null>(null);
	let backingUp = $state(false);

	onMount(() => {
		void loadBackups();
	});

	async function loadBackups(): Promise<void> {
		try {
			backups = await api.backupsInfo();
			backupsError = null;
		} catch (error) {
			backupsError = error instanceof Error ? error.message : String(error);
		}
	}

	async function backupNow(): Promise<void> {
		backingUp = true;
		try {
			await api.createBackup();
			await loadBackups();
			showToast('Backup saved', { tone: 'done' });
		} catch (error) {
			showToast(error instanceof Error ? error.message : String(error), { tone: 'problem' });
		} finally {
			backingUp = false;
		}
	}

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

<section>
	<h2>Backups</h2>
	{#if backups}
		<dl class="backup-meta">
			<div class="meta-row">
				<dt>Folder</dt>
				<dd><code>{backups.dir}</code></dd>
			</div>
			<div class="meta-row">
				<dt>Database</dt>
				<dd><code>{backups.database}</code></dd>
			</div>
			<div class="meta-row">
				<dt>Latest backup</dt>
				<dd title={auditTooltip(backups.latestAt)}>
					{#if backups.latestAt}
						{auditStamp(backups.latestAt)} ({backups.count} kept)
					{:else}
						None yet
					{/if}
				</dd>
			</div>
		</dl>
		<p class="backup-note">
			Automatic backups run at most once a day when the app opens and before migrations, keeping the
			seven newest copies. To restore a backup, quit Ant Studio, move <code>ant.db</code>,
			<code>ant.db-wal</code> and <code>ant.db-shm</code> aside, and copy a backup file in as
			<code>ant.db</code>.
		</p>
		<div class="backup-actions">
			<Button disabled={backingUp} onclick={() => void backupNow()}>
				{backingUp ? 'Backing up…' : 'Back up now'}
			</Button>
		</div>
	{:else if backupsError}
		<p class="form-error" role="alert">{backupsError}</p>
	{:else}
		<p class="backup-note">Loading backup status…</p>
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

	section + section {
		margin-top: var(--space-8);
	}

	.backup-meta {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
		margin: 0;
	}

	.meta-row {
		display: flex;
		justify-content: space-between;
		gap: var(--space-4);
		font-size: var(--text-sm);
	}

	.meta-row dt {
		color: var(--color-fg-muted);
		flex-shrink: 0;
	}

	.meta-row dd {
		margin: 0;
		text-align: right;
		overflow-wrap: anywhere;
	}

	.backup-note {
		margin: 0;
		color: var(--color-fg-muted);
		font-size: var(--text-sm);
		line-height: var(--leading-body);
	}

	.backup-actions {
		display: flex;
		align-items: center;
		gap: var(--space-3);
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
