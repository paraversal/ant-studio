<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { goto } from '$app/navigation';
	import { isTauri } from '@tauri-apps/api/core';
	import { open } from '@tauri-apps/plugin-dialog';
	import Button from '$components/Button.svelte';
	import Sheet from '$components/Sheet.svelte';
	import Confirm from '$components/Confirm.svelte';
	import EmptyState from '$components/EmptyState.svelte';
	import Skeleton from '$components/Skeleton.svelte';
	import { showToast } from '$kit/ui/toasts.svelte.ts';
	import { api } from '#lib/ipc/api';
	import { errorText } from '#lib/state.svelte';
	import { slugify } from '#lib/graph/model';
	import type { ProjectDto } from '#lib/ipc/bindings';

	let projects = $state<ProjectDto[]>([]);
	let allProjects = $state<ProjectDto[]>([]);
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
			allProjects = await api.listProjects(true);
			hasArchived = allProjects.some((project) => project.archivedAt !== null);
			if (!hasArchived) showArchived = false;
			projects = showArchived
				? allProjects
				: allProjects.filter((project) => project.archivedAt === null);
			loadError = null;
		} catch (cause) {
			loadError = errorText(cause);
		} finally {
			loading = false;
		}
	}

	function toggleArchived(): void {
		showArchived = !showArchived;
		projects = showArchived
			? allProjects
			: allProjects.filter((project) => project.archivedAt === null);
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
</script>

<header class="head">
	<h1>All projects</h1>
	<div class="head-actions">
		{#if showArchived || hasArchived}
			<Button onclick={toggleArchived}>
				{showArchived ? 'Hide archived' : 'Show archived'}
			</Button>
		{/if}
		{#if projects.length > 0}<Button variant="primary" onclick={openCreate}>
				Add project
			</Button>{/if}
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

{#if loading}
	<Skeleton lines={5} />
{:else if loadError}
	<EmptyState title="Couldn’t load projects">
		<p class="muted">{loadError}</p>
		{#snippet action()}<Button onclick={() => void load()}>Retry</Button>{/snippet}
	</EmptyState>
{:else if projects.length === 0}
	<EmptyState title="No projects">
		{#snippet action()}
			<Button variant="primary" onclick={openCreate}>Add project</Button>
		{/snippet}
	</EmptyState>
{:else}
	<div class="table-wrap">
		<table>
			<thead>
				<tr>
					<th scope="col">Project</th>

					<th scope="col" class="num">Nodes</th>
					<th scope="col" class="num">Active</th>
					<th scope="col" class="num">Attention</th>
					<th scope="col"><span class="sr-only">Actions</span></th>
				</tr>
			</thead>
			<tbody>
				{#each projects as project (project.id)}
					<tr>
						<td>
							<a class="project-link" href={`/p/${project.slug}`}>{project.name}</a>
							{#if project.archivedAt !== null}<span class="archived-label">Archived</span>{/if}
							{#if project.description}<span class="muted block">{project.description}</span>{/if}
							{#if project.path}<span class="block path">{project.path}</span>{/if}
						</td>
						<td class="num">{project.counts.nodes}</td>
						<td class="num">{project.counts.active}</td>
						<td class="num">
							<span class:attention={project.counts.attention > 0}>
								{project.counts.attention}
							</span>
						</td>
						<td class="actions">
							<Button label={`Edit ${project.name}`} onclick={() => openEdit(project)}>Edit</Button>
						</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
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
		gap: var(--space-8);
		padding-bottom: var(--space-6);
		border-bottom: var(--line) solid var(--color-rule);
	}

	.head-actions {
		display: flex;
		gap: var(--space-2);
	}

	h1 {
		margin: 0;
		font-size: var(--text-xl);
		line-height: var(--leading-tight);
		font-weight: var(--weight-strong);
	}

	.new-form {
		display: grid;
		gap: var(--space-4);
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

	.table-wrap {
		padding-top: var(--space-6);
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

	.num {
		text-align: right;
		font-variant-numeric: tabular-nums;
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
		color: var(--color-fg);
		font-weight: var(--weight-strong);
		text-decoration: none;
	}

	.project-link:hover {
		text-decoration: underline;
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

	.sr-only {
		position: absolute;
		width: var(--line);
		height: var(--line);
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}
</style>
