<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { goto } from '$app/navigation';
	import { isTauri } from '@tauri-apps/api/core';
	import { open } from '@tauri-apps/plugin-dialog';
	import Button from '$components/Button.svelte';
	import Confirm from '$components/Confirm.svelte';
	import Dot from '$components/Dot.svelte';
	import EmptyState from '$components/EmptyState.svelte';
	import SearchField from '$components/SearchField.svelte';
	import Sheet from '$components/Sheet.svelte';
	import Skeleton from '$components/Skeleton.svelte';
	import { showToast } from '$kit/ui/toasts.svelte.ts';
	import { auditStamp, auditTime, auditTooltip } from '#lib/graph/time';
	import { slugify } from '#lib/graph/model';
	import { api } from '#lib/ipc/api';
	import type { AttentionDto, DiscoveredProjectDto, EventDto, ProjectDto } from '#lib/ipc/bindings';
	import { errorText, paletteContext } from '#lib/state.svelte';

	let allProjects = $state<ProjectDto[]>([]);
	let attentionRows = $state<AttentionDto[]>([]);
	let recentEvents = $state<EventDto[]>([]);
	let searchQuery = $state('');
	let hasArchived = $state(false);
	let loading = $state(true);
	let creating = $state(false);
	let loadError = $state<string | null>(null);
	let error = $state<string | null>(null);
	let name = $state('');
	let path = $state('');
	let description = $state('');
	let showForm = $state(false);
	let editing = $state<ProjectDto | null>(null);
	let showArchived = $state(false);
	let pendingDelete = $state<ProjectDto | null>(null);
	let confirmOpen = $state(false);
	let working = $state<string | null>(null);

	let showDiscover = $state(false);
	let discoverDir = $state('');
	let scanning = $state(false);
	let importing = $state(false);
	let discoverError = $state<string | null>(null);
	let candidates = $state<DiscoveredProjectDto[]>([]);
	let selectedSlugs = $state<string[]>([]);
	let scannedOnce = $state(false);

	const visibleBase = $derived(
		showArchived ? allProjects : allProjects.filter((project) => project.archivedAt === null)
	);
	const projects = $derived.by(() => {
		const term = searchQuery.trim().toLowerCase();
		if (!term) return visibleBase;
		return visibleBase.filter(
			(project) =>
				project.name.toLowerCase().includes(term) ||
				(project.path?.toLowerCase().includes(term) ?? false)
		);
	});
	const visibleAttention = $derived(attentionRows.slice(0, 20));
	const visibleEvents = $derived(recentEvents.slice(0, 10));

	const slug = $derived(editing ? editing.slug : slugify(name, 'project'));
	const collision = $derived(
		name.trim()
			? allProjects.find((project) => project.slug === slug && project.id !== editing?.id)
			: undefined
	);
	const canSave = $derived(name.trim().length > 0 && !collision && !creating);

	onMount(() => {
		void load();
		const changed = (): void => void load();
		window.addEventListener('ant:data-changed', changed);
		window.addEventListener('ant:new-project', openCreate);
		return () => {
			window.removeEventListener('ant:data-changed', changed);
			window.removeEventListener('ant:new-project', openCreate);
		};
	});

	async function load(): Promise<void> {
		try {
			const [nextProjects, nextAttention, nextEvents] = await Promise.all([
				api.listProjects(true),
				api.attention(null),
				api.events(null, 10)
			]);
			allProjects = nextProjects;
			hasArchived = nextProjects.some((project) => project.archivedAt !== null);
			if (!hasArchived) showArchived = false;
			attentionRows = nextAttention;
			recentEvents = nextEvents;
			loadError = null;
		} catch (cause) {
			loadError = errorText(cause);
		} finally {
			loading = false;
		}
	}

	function toggleArchived(): void {
		showArchived = !showArchived;
	}

	function openCreate(): void {
		editing = null;
		name = '';
		path = '';
		description = '';
		error = null;
		showForm = true;
		void tick().then(() => document.getElementById('new-project')?.focus());
	}

	function openEdit(project: ProjectDto): void {
		editing = project;
		name = project.name;
		path = project.path ?? '';
		description = project.description;
		error = null;
		showForm = true;
		void tick().then(() => document.getElementById('new-project')?.focus());
	}

	function closeForm(): void {
		showForm = false;
		editing = null;
		name = '';
		path = '';
		description = '';
	}

	async function save(): Promise<void> {
		if (!canSave) return;
		creating = true;
		try {
			if (editing) {
				await api.updateProject(editing.slug, name.trim(), path.trim() || null, description.trim());
				closeForm();
				await load();
				window.dispatchEvent(new CustomEvent('ant:data-changed'));
				showToast('Project saved', { tone: 'done' });
			} else {
				const project = await api.createProject(
					slug,
					name.trim(),
					path.trim() || null,
					description.trim()
				);
				closeForm();
				await load();
				window.dispatchEvent(new CustomEvent('ant:data-changed'));
				showToast('Project added', { tone: 'done' });
				await goto(`/p/${project.slug}`);
			}
		} catch (cause) {
			error = errorText(cause);
		} finally {
			creating = false;
		}
	}

	async function chooseFolder(): Promise<void> {
		if (!isTauri()) return;
		const picked = await open({ directory: true, multiple: false, title: 'Project folder' });
		if (typeof picked === 'string') path = picked;
	}

	async function openDiscover(): Promise<void> {
		discoverError = null;
		candidates = [];
		selectedSlugs = [];
		scannedOnce = false;
		if (isTauri()) {
			const picked = await open({
				directory: true,
				multiple: false,
				title: 'Scan folder for repositories'
			});
			if (typeof picked !== 'string') return;
			discoverDir = picked;
			showDiscover = true;
			await scanFolder();
		} else {
			showDiscover = true;
			void tick().then(() => document.getElementById('discover-dir')?.focus());
		}
	}

	async function chooseDiscoverDir(): Promise<void> {
		if (!isTauri()) return;
		const picked = await open({
			directory: true,
			multiple: false,
			title: 'Scan folder for repositories'
		});
		if (typeof picked === 'string') {
			discoverDir = picked;
			await scanFolder();
		}
	}

	async function scanFolder(): Promise<void> {
		const target = discoverDir.trim();
		if (!target) {
			discoverError = 'Enter a parent folder path';
			return;
		}
		scanning = true;
		discoverError = null;
		try {
			const found = await api.discoverProjects(target);
			candidates = found;
			selectedSlugs = found.map((item) => item.slug);
			scannedOnce = true;
		} catch (cause) {
			discoverError = errorText(cause);
		} finally {
			scanning = false;
		}
	}

	function toggleCandidate(candidateSlug: string): void {
		selectedSlugs = selectedSlugs.includes(candidateSlug)
			? selectedSlugs.filter((item) => item !== candidateSlug)
			: [...selectedSlugs, candidateSlug];
	}

	async function confirmDiscover(): Promise<void> {
		const picked = candidates.filter((item) => selectedSlugs.includes(item.slug));
		if (picked.length === 0) return;
		importing = true;
		discoverError = null;
		try {
			for (const item of picked) {
				await api.createProject(item.slug, item.name, item.path, '');
			}
			showDiscover = false;
			await load();
			window.dispatchEvent(new CustomEvent('ant:data-changed'));
			const first = picked[0];
			showToast(
				picked.length === 1 && first ? `Added "${first.name}"` : `Added ${picked.length} projects`,
				{ tone: 'done' }
			);
		} catch (cause) {
			discoverError = errorText(cause);
		} finally {
			importing = false;
		}
	}

	async function archive(project: ProjectDto): Promise<void> {
		working = project.slug;
		try {
			await api.archiveProject(project.slug, project.archivedAt === null);
			closeForm();
			await load();
			window.dispatchEvent(new CustomEvent('ant:data-changed'));
			showToast(project.archivedAt === null ? 'Project archived' : 'Project restored', {
				tone: 'done'
			});
		} catch (cause) {
			error = errorText(cause);
		} finally {
			working = null;
		}
	}

	async function remove(): Promise<void> {
		const project = pendingDelete;
		if (!project) return;
		working = project.slug;
		try {
			await api.deleteProject(project.slug, true);
			pendingDelete = null;
			await load();
			window.dispatchEvent(new CustomEvent('ant:data-changed'));
			showToast(`Deleted "${project.name}"`, { tone: 'done' });
		} catch (cause) {
			error = errorText(cause);
		} finally {
			working = null;
		}
	}

	function rowKeydown(event: KeyboardEvent): void {
		if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
		const row = (event.currentTarget as HTMLElement).closest('tr');
		if (!row) return;
		const sibling =
			event.key === 'ArrowDown'
				? (row.nextElementSibling as HTMLElement | null)
				: (row.previousElementSibling as HTMLElement | null);
		const link = sibling?.querySelector<HTMLAnchorElement>('a.project-link');
		if (!link) return;
		event.preventDefault();
		link.focus();
	}
</script>

<header class="head">
	<h1>All projects</h1>
	<div class="head-actions">
		{#if allProjects.length > 0}
			<div class="search-box">
				<SearchField
					value={searchQuery}
					placeholder="Filter projects"
					oninput={(value) => (searchQuery = value)}
				/>
			</div>
		{/if}
		{#if showArchived || hasArchived}
			<Button onclick={toggleArchived}>
				{showArchived ? 'Hide archived' : 'Show archived'}
			</Button>
		{/if}
		<Button onclick={() => void openDiscover()}>Add from folder</Button>
		{#if allProjects.length > 0}
			<Button variant="primary" onclick={openCreate}>Add project</Button>
		{/if}
	</div>
</header>

{#if error && !showForm}
	<p class="form-error" role="alert">{error}</p>
{/if}

<Sheet bind:open={showForm} title={editing ? 'Edit project' : 'Add project'} onclose={closeForm}>
	<form
		class="new-form"
		onsubmit={(event) => {
			event.preventDefault();
			void save();
		}}
	>
		<div class="field">
			<label class="form-label" for="new-project">Name</label>
			<input id="new-project" bind:value={name} placeholder="Lancelot" disabled={creating} />
		</div>
		<div class="field">
			<label class="form-label" for="new-path">Path <span>optional</span></label>
			<span class="path-row">
				<input
					id="new-path"
					bind:value={path}
					placeholder="~/Files/projects/lancelot"
					disabled={creating}
				/>
				{#if isTauri()}
					<Button onclick={() => void chooseFolder()}>Choose…</Button>
				{/if}
			</span>
		</div>
		<div class="field">
			<label class="form-label" for="new-description">Description <span>optional</span></label>
			<textarea id="new-description" bind:value={description} rows="2" disabled={creating}
			></textarea>
		</div>
		<div class="preview">
			<span>Key</span>
			<code>{slug}</code>
			{#if collision}
				<span class="conflict" role="alert">Already used by {collision.name}</span>
			{:else if editing}
				<span>Read-only</span>
			{/if}
		</div>
		{#if error}<p class="form-error" role="alert">{error}</p>{/if}
		{#if editing}
			<div class="manage">
				<Button busy={working === editing.slug} onclick={() => editing && void archive(editing)}>
					{editing.archivedAt === null ? 'Archive project' : 'Restore project'}
				</Button>
				<Button
					variant="danger"
					onclick={() => {
						pendingDelete = editing;
						closeForm();
						confirmOpen = true;
					}}
				>
					Delete project
				</Button>
			</div>
		{/if}
		<div class="submit">
			<Button type="button" onclick={closeForm}>Cancel</Button>
			<Button type="submit" variant="primary" busy={creating} disabled={!canSave}>
				{editing ? 'Save project' : 'Add project'}
			</Button>
		</div>
	</form>
</Sheet>

<Sheet bind:open={showDiscover} title="Add from folder" onclose={() => (showDiscover = false)}>
	<div class="discover-body">
		<form
			class="discover-bar"
			onsubmit={(event) => {
				event.preventDefault();
				void scanFolder();
			}}
		>
			<input
				id="discover-dir"
				bind:value={discoverDir}
				placeholder="~/Files/projects"
				aria-label="Folder to scan"
				disabled={scanning || importing}
			/>
			{#if isTauri()}
				<Button
					type="button"
					onclick={() => void chooseDiscoverDir()}
					disabled={scanning || importing}
				>
					Choose…
				</Button>
			{/if}
			<Button type="submit" busy={scanning} disabled={importing || !discoverDir.trim()}>
				Scan
			</Button>
		</form>
		{#if discoverError}
			<p class="form-error" role="alert">{discoverError}</p>
		{/if}
		{#if scannedOnce && candidates.length === 0}
			<p class="muted">No untracked repository folders found here.</p>
		{:else if candidates.length > 0}
			<ul class="candidate-list" aria-label="Discovered repositories">
				{#each candidates as item (item.path)}
					<li>
						<label class="candidate-row">
							<input
								type="checkbox"
								checked={selectedSlugs.includes(item.slug)}
								disabled={importing}
								onchange={() => toggleCandidate(item.slug)}
							/>
							<span class="candidate-info">
								<span class="candidate-title">
									<strong>{item.name}</strong>
									<span class="marker">{item.marker}</span>
								</span>
								<span class="muted">{item.slug} · {item.path}</span>
							</span>
						</label>
					</li>
				{/each}
			</ul>
			<div class="submit">
				<Button type="button" onclick={() => (showDiscover = false)} disabled={importing}>
					Cancel
				</Button>
				<Button
					type="button"
					variant="primary"
					busy={importing}
					disabled={selectedSlugs.length === 0}
					onclick={() => void confirmDiscover()}
				>
					Add {selectedSlugs.length}
					{selectedSlugs.length === 1 ? 'project' : 'projects'}
				</Button>
			</div>
		{/if}
	</div>
</Sheet>

{#if loading}
	<Skeleton lines={5} />
{:else if loadError}
	<EmptyState title="Couldn’t load projects">
		<p class="muted">{loadError}</p>
		{#snippet action()}<Button onclick={() => void load()}>Retry</Button>{/snippet}
	</EmptyState>
{:else if allProjects.length === 0}
	<EmptyState title="No projects">
		{#snippet action()}
			<Button variant="primary" onclick={openCreate}>Add project</Button>
		{/snippet}
	</EmptyState>
{:else}
	{#if projects.length === 0}
		<EmptyState title="No matching projects">
			{#snippet action()}
				<Button onclick={() => (searchQuery = '')}>Clear search</Button>
			{/snippet}
		</EmptyState>
	{:else}
		<div class="table-wrap">
			<table>
				<thead>
					<tr>
						<th scope="col">Project</th>
						<th scope="col" class="num">Active</th>
						<th scope="col" class="num">Needs attention</th>
						<th scope="col" class="num">Last change</th>
						<th scope="col"><span class="sr-only">Actions</span></th>
					</tr>
				</thead>
				<tbody>
					{#each projects as project (project.id)}
						<tr
							class="project-row"
							class:current={paletteContext.activeProjectSlug === project.slug}
						>
							<td>
								<a class="project-link" href={`/p/${project.slug}`} onkeydown={rowKeydown}>
									{#if paletteContext.activeProjectSlug === project.slug}
										<span class="current-mark" aria-hidden="true"></span>
									{/if}
									{project.name}
								</a>
								{#if project.archivedAt !== null}<span class="archived-label">Archived</span>{/if}
								{#if project.description}<span class="muted block">{project.description}</span>{/if}
								{#if project.path}<span class="block path" title={project.path}>
										{project.path}
									</span>{/if}
							</td>
							<td class="num">{project.counts.active}</td>
							<td class="num">
								<span class:attention={project.counts.attention > 0}>
									{project.counts.attention}
								</span>
							</td>
							<td class="num muted" title={auditTooltip(project.lastEventAt)}>
								{auditTime(project.lastEventAt)}
							</td>
							<td class="actions">
								<Button label={`Edit ${project.name}`} onclick={() => openEdit(project)}>
									Edit
								</Button>
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	{/if}

	{#if visibleAttention.length > 0}
		<section class="section" aria-labelledby="attention-heading">
			<div class="section-head">
				<h2 id="attention-heading">Needs attention</h2>
				<span class="muted">{attentionRows.length}</span>
			</div>
			<div class="table-wrap">
				<table>
					<thead>
						<tr>
							<th scope="col">Project</th>
							<th scope="col">Node</th>
							<th scope="col">Status</th>
							<th scope="col">Reason</th>
						</tr>
					</thead>
					<tbody>
						{#each visibleAttention as item (`${item.projectSlug}:${item.key}`)}
							<tr
								class="click-row"
								onclick={() =>
									void goto(`/p/${item.projectSlug}?node=${encodeURIComponent(item.key)}`)}
							>
								<td class="muted">{item.projectName}</td>
								<td>
									<a
										class="project-link"
										href={`/p/${item.projectSlug}?node=${encodeURIComponent(item.key)}`}
										onclick={(event) => event.stopPropagation()}
									>
										{item.title}
									</a>
								</td>
								<td>
									<span class="status-cell">
										<Dot
											tone={item.tone === 'danger' ? 'error' : 'warning'}
											label={item.statusLabel}
										/>
										<span>{item.statusLabel}</span>
									</span>
								</td>
								<td class="muted">{item.reason}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		</section>
	{/if}

	{#if visibleEvents.length > 0}
		<section class="section" aria-labelledby="recent-heading">
			<div class="section-head">
				<h2 id="recent-heading">Recent</h2>
			</div>
			<ul class="recent-list">
				{#each visibleEvents as event (event.id)}
					<li class="recent-row">
						<a class="recent-project" href={`/p/${event.projectSlug}`}>
							{event.projectName || event.projectSlug}
						</a>
						<span class="recent-summary">{event.summary}</span>
						<span class="recent-actor">{event.actor}</span>
						<span class="recent-time muted" title={auditTooltip(event.at)}>
							{auditStamp(event.at)}
						</span>
					</li>
				{/each}
			</ul>
		</section>
	{/if}
{/if}

<Confirm
	bind:open={confirmOpen}
	message={pendingDelete
		? `Delete "${pendingDelete.name}"? ${pendingDelete.counts.nodes} nodes and ${pendingDelete.counts.edges} edges will go.`
		: 'Delete?'}
	confirmLabel="Delete"
	onconfirm={() => void remove()}
	oncancel={() => (pendingDelete = null)}
/>

<style>
	.head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-4);
		flex-wrap: wrap;
		padding-bottom: var(--space-6);
		border-bottom: var(--line) solid var(--color-rule);
	}

	.head-actions {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		flex-wrap: wrap;
	}

	.search-box {
		width: calc(var(--space-16) * 3);
	}

	h1 {
		margin: 0;
		font-size: var(--text-xl);
		line-height: var(--leading-tight);
		font-weight: var(--weight-strong);
	}

	h2 {
		margin: 0;
		font-size: var(--text-md);
		font-weight: var(--weight-strong);
	}

	.new-form,
	.discover-body {
		display: grid;
		gap: var(--space-4);
	}

	.discover-bar {
		display: flex;
		gap: var(--space-2);
		align-items: center;
	}

	.discover-bar input {
		flex: 1;
		min-width: 0;
	}

	.candidate-list {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
		margin: 0;
		padding: 0;
		list-style: none;
		max-height: calc(var(--space-16) * 5);
		overflow-y: auto;
	}

	.candidate-row {
		display: flex;
		align-items: flex-start;
		gap: var(--space-3);
		padding: var(--space-2) var(--space-3);
		border: var(--line) solid var(--color-rule);
		border-radius: var(--radius-m);
		cursor: default;
	}

	.candidate-row:hover {
		background: var(--color-hover);
	}

	.candidate-info {
		display: flex;
		flex-direction: column;
		gap: var(--space-1);
		min-width: 0;
	}

	.candidate-title {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		font-size: var(--text-sm);
	}

	.marker {
		padding: 0 var(--space-2);
		border: var(--line) solid var(--color-rule);
		border-radius: var(--radius-s);
		color: var(--color-fg-muted);
		font-size: var(--text-xs);
	}

	.manage,
	.submit {
		display: flex;
		gap: var(--space-2);
		border-top: var(--line) solid var(--color-rule);
		padding-top: var(--space-3);
	}

	.submit {
		justify-content: flex-end;
	}

	.archived-label {
		margin-left: var(--space-2);
		color: var(--color-fg-muted);
		font-size: var(--text-xs);
	}

	.field {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
		min-width: 0;
	}

	.form-label span {
		color: var(--color-fg-muted);
		font-weight: var(--weight-regular);
	}

	.path-row {
		display: flex;
		gap: var(--space-1);
	}

	textarea {
		resize: vertical;
	}

	.preview {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		flex-wrap: wrap;
		color: var(--color-fg-muted);
		font-size: var(--text-xs);
	}

	code {
		padding: var(--space-1) var(--space-2);
		border: var(--line) solid var(--color-rule);
		border-radius: var(--radius-s);
		background: var(--color-bg-inset);
		color: var(--color-fg);
		font-family: inherit;
	}

	.conflict {
		color: var(--color-error);
	}

	.section {
		margin-top: var(--space-8);
	}

	.section-head {
		display: flex;
		align-items: baseline;
		gap: var(--space-2);
		margin-bottom: var(--space-2);
	}

	.table-wrap {
		padding-top: var(--space-4);
		overflow-x: auto;
	}

	table {
		width: 100%;
		border-collapse: collapse;
		font-size: var(--text-sm);
	}

	th,
	td {
		padding: var(--space-3);
		border-bottom: var(--line) solid var(--color-rule);
		text-align: left;
		vertical-align: middle;
	}

	th {
		color: var(--color-fg-muted);
		font-weight: var(--weight-strong);
	}

	.click-row {
		cursor: default;
	}

	.click-row:hover {
		background: var(--color-hover);
	}

	.num {
		text-align: right;
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}

	.path {
		max-width: calc(var(--space-16) * 6);
		overflow: hidden;
		color: var(--color-fg-muted);
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.actions {
		text-align: right;
		gap: var(--space-2);
	}

	.project-link {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		color: var(--color-fg);
		font-weight: var(--weight-strong);
		text-decoration: none;
	}

	.project-link:hover {
		text-decoration: underline;
	}

	.project-row.current .project-link {
		color: var(--color-accent);
	}

	.current-mark {
		width: var(--space-2);
		height: var(--space-2);
		border-radius: var(--radius-pill);
		background: var(--color-accent);
	}

	.status-cell {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		white-space: nowrap;
	}

	.muted {
		color: var(--color-fg-muted);
		font-weight: var(--weight-regular);
	}

	.block {
		display: block;
		margin-top: var(--space-1);
		font-size: var(--text-xs);
	}

	.attention {
		color: var(--color-warning);
		font-weight: var(--weight-strong);
	}

	.recent-list {
		display: flex;
		flex-direction: column;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.recent-row {
		display: grid;
		grid-template-columns: minmax(0, calc(var(--space-16) * 2)) minmax(0, 1fr) auto auto;
		align-items: center;
		gap: var(--space-3);
		padding: var(--space-2) 0;
		border-bottom: var(--line) solid var(--color-rule);
		font-size: var(--text-sm);
	}

	.recent-project {
		color: var(--color-fg);
		font-weight: var(--weight-strong);
		text-decoration: none;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.recent-project:hover {
		text-decoration: underline;
	}

	.recent-summary {
		min-width: 0;
		overflow-wrap: anywhere;
	}

	.recent-actor {
		color: var(--color-fg-muted);
		font-size: var(--text-xs);
		white-space: nowrap;
	}

	.recent-time {
		font-size: var(--text-xs);
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}

	.sr-only {
		position: absolute;
		width: var(--line);
		height: var(--line);
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}
</style>
