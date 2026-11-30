<script lang="ts">
	import '../app.css';
	import '#lib/styles/tokens.css';
	import '$kit/tokens/base.css';
	import '$kit/tokens/forms.css';
	import '#lib/motion/choices';
	import { onMount, tick } from 'svelte';
	import type { Snippet } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { isTauri } from '@tauri-apps/api/core';
	import { installBrowserBridge } from '$kit/ipc/browser';
	import { applyPlatform } from '$kit/desktop/platform.ts';
	import type { Binding } from '$kit/desktop/shortcuts.ts';
	import { watchReducedMotion } from '$kit/motion/mode.svelte.ts';
	import AppShell from '$components/AppShell.svelte';
	import Dot from '$components/Dot.svelte';
	import KindIcon from '$components/KindIcon.svelte';
	import Sidebar from '$components/Sidebar.svelte';
	import Toasts from '$components/Toasts.svelte';
	import CommandPalette from '$components/CommandPalette.svelte';
	import ShortcutsDialog from '$components/ShortcutsDialog.svelte';
	import { shortcuts } from '#lib/shortcuts';
	import { api } from '#lib/ipc/api';
	import { paletteContext, settings } from '#lib/state.svelte';
	import { applyCurrent, followThemes, loadThemes, themeState } from '#lib/theme.svelte';
	import type { ProjectDto } from '#lib/ipc/bindings';

	let { children }: { children: Snippet } = $props();
	const dev = import.meta.env.DEV;
	let paletteOpen = $state(false);
	let shortcutsOpen = $state(false);
	let projects = $state<ProjectDto[]>([]);

	if (dev && !isTauri()) installBrowserBridge();

	const commands = $derived.by(() => {
		const list = [
			...projects.map((project) => ({
				id: `project:${project.slug}`,
				label: `Project · ${project.name}`,
				group: 'Projects',
				keywords: [project.slug, project.path ?? ''],
				run: () => void goto(`/p/${project.slug}`)
			})),
			...(paletteContext.projectSlug
				? paletteContext.nodes.map((node) => ({
						id: `node:${paletteContext.projectSlug}:${node.key}`,
						label: `Node · ${node.title} · ${node.kindLabel}`,
						group: paletteContext.projectName ?? 'Nodes',
						keywords: [node.key, node.kindLabel],
						run: () =>
							void goto(`/p/${paletteContext.projectSlug}?node=${encodeURIComponent(node.key)}`)
					}))
				: []),
			{
				id: 'projects',
				label: 'Go to all projects',
				group: 'Go',
				shortcut: 'mod+1',
				run: () => void goto('/')
			},
			{
				id: 'settings',
				label: 'Open settings',
				group: 'Go',
				shortcut: 'mod+2',
				run: () => void goto('/settings')
			},
			{
				id: 'add',
				label: 'New project',
				group: 'Actions',
				shortcut: 'mod+n',
				run: addFromPalette
			},
			...(paletteContext.projectSlug
				? [
						{
							id: 'new-node',
							label: 'New node',
							group: 'Actions',
							shortcut: 'n',
							run: () => window.dispatchEvent(new Event('ant:new-node'))
						},
						{
							id: 'kinds',
							label: 'Edit kinds',
							group: 'Actions',
							shortcut: 'e',
							run: () => window.dispatchEvent(new Event('ant:open-kinds'))
						}
					]
				: [])
		];
		return list;
	});

	const bindings: Binding[] = [
		{
			spec: 'mod+k',
			scope: 'global',
			run: () => (paletteOpen = true),
			label: 'Command palette'
		},
		{ spec: 'mod+/', scope: 'global', run: () => (shortcutsOpen = true), label: 'Keyboard' },
		{ spec: 'mod+1', scope: 'global', run: () => void goto('/'), label: 'Projects' },
		{ spec: 'mod+2', scope: 'global', run: () => void goto('/settings'), label: 'Settings' },
		{ spec: 'mod+n', scope: 'global', run: () => void addFromPalette(), label: 'Add a project' }
	];

	async function addFromPalette(): Promise<void> {
		await goto('/');
		await tick();
		window.dispatchEvent(new Event('ant:new-project'));
	}

	async function loadProjects(): Promise<void> {
		try {
			projects = await api.listProjects();
		} catch {
			// The count is a hint; the project page shows the real error.
		}
	}

	function attentionDot(project: ProjectDto): 'warning' | 'info' | null {
		if (project.counts.attention > 0) return 'warning';
		if (project.counts.active > 0) return 'info';
		return null;
	}

	$effect(() => {
		void settings.appearance;
		void settings.theme;
		void settings.reducedMotion;
		if (themeState.ready) applyCurrent();
	});

	onMount(() => {
		applyPlatform();
		if (isTauri()) document.documentElement.dataset.tauri = 'true';
		for (const binding of bindings) shortcuts.add(binding);
		void settings.load().then(() => loadThemes(true));
		void loadProjects();
		const stopTheme = followThemes();
		const stopMotion = watchReducedMotion();
		let lastVersion: number | null = null;
		let watch: ReturnType<typeof setInterval> | undefined;

		const poll = async (): Promise<void> => {
			try {
				const version = await api.dbVersion();
				if (lastVersion !== null && version !== lastVersion) {
					window.dispatchEvent(new CustomEvent('ant:data-changed', { detail: version }));
				}
				lastVersion = version;
			} catch {
				// A closed database is the page's problem; keep the last count.
			}
		};

		const start = (): void => {
			if (watch !== undefined) return;
			watch = setInterval(() => void poll(), 1000);
		};

		const stop = (): void => {
			if (watch === undefined) return;
			clearInterval(watch);
			watch = undefined;
		};

		const visibility = (): void => {
			if (document.visibilityState === 'visible') {
				void poll();
				start();
			} else {
				stop();
			}
		};

		document.addEventListener('visibilitychange', visibility);
		visibility();

		const changed = (): void => void loadProjects();
		window.addEventListener('ant:data-changed', changed);
		const onKey = (event: KeyboardEvent): void => {
			const dialog = document.querySelector(
				'dialog[open], [aria-modal="true"], [role="alertdialog"]'
			);
			if (event.defaultPrevented || dialog) return;
			if (shortcuts.handle(event, 'panel')) event.preventDefault();
		};
		window.addEventListener('keydown', onKey);
		return () => {
			for (const { spec, scope } of bindings) shortcuts.remove(spec, scope);
			stopTheme();
			stopMotion();
			stop();
			document.removeEventListener('visibilitychange', visibility);
			window.removeEventListener('ant:data-changed', changed);
			window.removeEventListener('keydown', onKey);
		};
	});
</script>

<AppShell flush={page.url.pathname.startsWith('/p/')}>
	{#snippet sidebar()}
		<Sidebar brand="Ant Studio" current={page.url.pathname} items={[]}>
			<ul class="projects" aria-label="Projects">
				<li>
					<a
						href="/"
						aria-current={page.url.pathname === '/' ? 'page' : undefined}
						class:current={page.url.pathname === '/'}
					>
						<KindIcon name="layers" /><span class="label">All projects</span>
						<span class="count">{projects.length}</span>
					</a>
				</li>
				{#each projects as project (project.id)}
					<li>
						<a
							href={`/p/${project.slug}`}
							aria-current={page.url.pathname === `/p/${project.slug}` ? 'page' : undefined}
							class:current={page.url.pathname === `/p/${project.slug}`}
						>
							{#if attentionDot(project)}
								<Dot
									tone={attentionDot(project) ?? 'muted'}
									label={project.counts.attention > 0
										? `${project.counts.attention} need attention`
										: `${project.counts.active} active`}
								/>
							{:else}
								<span class="no-dot" aria-hidden="true"></span>
							{/if}
							<span class="label">{project.name}</span>
						</a>
					</li>
				{/each}
			</ul>
			{#snippet footer()}
				<div class="projects">
					<a
						href="/settings"
						aria-current={page.url.pathname === '/settings' ? 'page' : undefined}
						class:current={page.url.pathname === '/settings'}
					>
						<KindIcon name="wrench" /><span class="label">Settings</span>
					</a>
				</div>
			{/snippet}
		</Sidebar>
	{/snippet}
	{#key page.params.slug}{@render children()}{/key}
</AppShell>

<Toasts />
<CommandPalette bind:open={paletteOpen} {commands} />
<ShortcutsDialog bind:open={shortcutsOpen} groups={shortcutsOpen ? shortcuts.list() : []} />

<style>
	.projects {
		display: flex;
		flex-direction: column;
		gap: var(--space-1);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.projects a {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		min-height: var(--space-8);
		padding: 0 var(--space-3);
		border-radius: var(--radius-m);
		color: var(--color-fg-muted);
		text-decoration: none;
	}

	.projects a:hover {
		background: var(--color-hover);
		color: var(--color-fg);
		text-decoration: none;
	}

	.projects a.current {
		background: var(--color-selection);
		color: var(--color-fg);
		font-weight: var(--weight-strong);
	}

	.label {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.no-dot {
		width: var(--space-2);
		flex: none;
	}

	.count {
		min-width: var(--space-5);
		color: var(--color-fg-muted);
		font-size: var(--text-xs);
		font-variant-numeric: tabular-nums;
		text-align: right;
	}
</style>
