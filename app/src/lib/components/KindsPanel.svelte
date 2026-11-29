<script lang="ts">
	import Button from './Button.svelte';
	import Confirm from './Confirm.svelte';
	import Field from './Field.svelte';
	import KindIcon from './KindIcon.svelte';
	import Panel from './Panel.svelte';
	import Segmented from './Segmented.svelte';
	import Select from './Select.svelte';
	import type { GraphDto } from '#lib/ipc/bindings';
	import { iconPaths } from '#lib/graph/icons';
	import {
		TONES,
		draftOfEdgeKind,
		draftOfKind,
		edgeKindDraftSlug,
		kindDraftSlug,
		newEdgeKindDraft,
		newKindDraft,
		nextStatusId,
		type EdgeKindDraft,
		type KindDraft
	} from '#lib/graph/kinds';

	let {
		graph,
		busy = false,
		error = null,
		onclose,
		onSaveKind,
		onDeleteKind,
		onSaveEdgeKind,
		onDeleteEdgeKind,
		onFilter,
		onClearError
	}: {
		graph: GraphDto;
		busy?: boolean;
		error?: string | null;
		onclose: () => void;
		onSaveKind: (draft: KindDraft, isNew: boolean) => Promise<boolean>;
		onDeleteKind: (slug: string) => Promise<boolean>;
		onSaveEdgeKind: (draft: EdgeKindDraft, isNew: boolean) => Promise<boolean>;
		onDeleteEdgeKind: (slug: string) => Promise<boolean>;
		onFilter: (kind: string, status?: string) => void;
		onClearError?: () => void;
	} = $props();

	let savedStatuses = $state.raw<Set<object>>(new Set());
	let usedStatus = $state<string | null>(null);
	let tab = $state<'nodes' | 'edges'>('nodes');
	let kind = $state<KindDraft | null>(null);
	let edge = $state<EdgeKindDraft | null>(null);
	let localError = $state<string | null>(null);
	let saving = $state(false);
	let touchedSlug = $state(false);
	let confirmOpen = $state(false);
	let pending = $state<{
		type: 'node' | 'edge';
		slug: string;
		label: string;
		count: number;
	} | null>(null);

	const icons = Object.keys(iconPaths)
		.filter((name) => name !== 'fallback')
		.sort();
	const tones = TONES.map((tone) => ({ value: tone, label: tone }));
	const nodeUse = (slug: string): number =>
		graph.nodes.filter((node) => node.kindSlug === slug).length;
	const edgeUse = (slug: string): number =>
		graph.edges.filter((item) => item.kindSlug === slug).length;
	const statusError = $derived(
		error?.includes('status') || error?.includes('Status') ? error : null
	);

	function clearErrors(): void {
		localError = null;
		usedStatus = null;
		onClearError?.();
	}

	function backToKinds(): void {
		kind = null;
		clearErrors();
	}

	function backToEdges(): void {
		edge = null;
		clearErrors();
	}

	function editKind(slug: string): void {
		const found = graph.kinds.find((item) => item.slug === slug);
		if (!found) return;
		kind = draftOfKind(found);
		savedStatuses = new Set(kind.statuses);
		clearErrors();
		edge = null;
		touchedSlug = true;
	}

	function addKind(): void {
		kind = newKindDraft(graph.kinds.length);
		savedStatuses = new Set();
		clearErrors();
		edge = null;
		touchedSlug = false;
	}

	function editEdge(slug: string): void {
		const found = graph.edgeKinds.find((item) => item.slug === slug);
		if (!found) return;
		edge = draftOfEdgeKind(found);
		clearErrors();
		kind = null;
		touchedSlug = true;
	}

	function addEdge(): void {
		edge = newEdgeKindDraft(graph.edgeKinds.length);
		clearErrors();
		kind = null;
		touchedSlug = false;
	}

	function labelInput(value: string): void {
		if (!kind) return;
		kind.label = value;
		if (kind.original === null && !touchedSlug) kind.slug = kindDraftSlug(value);
	}

	function edgeLabelInput(value: string): void {
		if (!edge) return;
		edge.label = value;
		if (edge.original === null && !touchedSlug) edge.slug = edgeKindDraftSlug(value);
	}

	function addStatus(): void {
		if (!kind) return;
		const id = nextStatusId(kind.statuses);
		kind.statuses.push({ id, label: 'New status', tone: 'neutral' });
	}

	function removeStatus(index: number): void {
		if (!kind || kind.statuses.length <= 1) return;
		const id = kind.statuses[index]?.id;
		const count = graph.nodes.filter(
			(node) => node.kindSlug === kind?.original && node.status === id
		).length;
		usedStatus = null;
		if (count && id) {
			usedStatus = id;
			localError = `${count} ${count === 1 ? 'node uses' : 'nodes use'} this status.`;
			return;
		}
		const [removed] = kind.statuses.splice(index, 1);
		if (removed && kind.defaultStatus === removed.id) {
			kind.defaultStatus = kind.statuses[0]?.id ?? '';
		}
	}

	function validateKind(draft: KindDraft): string | null {
		if (!draft.label.trim()) return 'A label is required';
		if (draft.statuses.length === 0) return 'A kind needs at least one status';
		const ids = new Set<string>();
		for (const status of draft.statuses) {
			if (!/^[a-z][a-z0-9-]*$/.test(status.id)) return `"${status.id}" is not a valid status id`;
			if (ids.has(status.id)) return `Status id "${status.id}" is repeated`;
			ids.add(status.id);
			if (!status.label.trim()) return `Status "${status.id}" needs a label`;
		}
		if (!ids.has(draft.defaultStatus)) return 'Choose a default status';
		return null;
	}

	async function saveKind(): Promise<void> {
		if (!kind || saving) return;
		const problem = validateKind(kind);
		if (problem) {
			localError = problem;
			return;
		}
		localError = null;
		saving = true;
		const wasNew = kind.original === null;
		const ok = await onSaveKind(
			{ ...kind, statuses: kind.statuses.map((status) => ({ ...status })) },
			wasNew
		);
		saving = false;
		if (ok && kind) {
			kind.original = kind.slug;
			savedStatuses = new Set(kind.statuses);
		}
	}

	async function saveEdge(): Promise<void> {
		if (!edge || saving) return;
		if (!edge.label.trim() || !edge.inverseLabel.trim()) {
			localError = 'Both edge labels are required';
			return;
		}
		localError = null;
		saving = true;
		const wasNew = edge.original === null;
		const ok = await onSaveEdgeKind({ ...edge }, wasNew);
		saving = false;
		if (ok && wasNew) edge.original = edge.slug;
	}

	function askDelete(type: 'node' | 'edge', slug: string, label: string, count: number): void {
		if (count) {
			localError = `${label} is used by ${count} ${type === 'node' ? 'node' : 'edge'}${count === 1 ? '' : 's'}.`;
			return;
		}
		pending = { type, slug, label, count };
		confirmOpen = true;
	}

	async function confirmDelete(): Promise<void> {
		if (!pending) return;
		const target = pending;
		pending = null;
		if (target.type === 'node') {
			const ok = await onDeleteKind(target.slug);
			if (ok && kind?.original === target.slug) kind = null;
		} else {
			const ok = await onDeleteEdgeKind(target.slug);
			if (ok && edge?.original === target.slug) edge = null;
		}
	}
</script>

<Panel title="Kinds" label="Kinds" {onclose}>
	<Segmented
		bind:value={tab}
		label="Kind type"
		variant="tabs"
		onchange={() => clearErrors()}
		options={[
			{ value: 'nodes', label: 'Node kinds' },
			{ value: 'edges', label: 'Edge kinds' }
		]}
	/>

	{#if tab === 'nodes'}
		{#if !kind}<div class="kind-list">
				{#each graph.kinds as item (item.slug)}
					{@const count = nodeUse(item.slug)}
					<button type="button" class="kind-row" onclick={() => editKind(item.slug)}>
						<KindIcon name={item.icon} />
						<span class="name">{item.label}</span>
						<span class="use">
							{count}
							{count === 1 ? 'node' : 'nodes'}
						</span>
					</button>
				{/each}
				<div class="list-actions">
					<Button onclick={addKind}>Add kind</Button>
				</div>
			</div>
		{:else}
			<div class="editor-head">
				<Button onclick={backToKinds}>Back to node kinds</Button>
				<span class="editor-badge">
					<KindIcon name={kind.icon} />
					<span>{kind.label.trim() || 'New kind'}</span>
				</span>
			</div>
			<form
				class="editor"
				onsubmit={(event) => {
					event.preventDefault();
					void saveKind();
				}}
			>
				<Field label="Label" id="kind-label">
					<input
						id="kind-label"
						value={kind.label}
						oninput={(event) => labelInput(event.currentTarget.value)}
						disabled={busy}
						placeholder="Experiment"
					/>
				</Field>
				<div class="row">
					<Field label="Key" id="kind-slug">
						<input
							id="kind-slug"
							value={kind.slug}
							oninput={(event) => {
								touchedSlug = true;
								if (kind) kind.slug = event.currentTarget.value;
							}}
							disabled={busy || kind.original !== null}
						/>
					</Field>
					<div class="icon-pick">
						<span class="icon-preview" aria-hidden="true"><KindIcon name={kind.icon} /></span>
						<Select
							label="Icon"
							value={kind.icon}
							options={icons.map((name) => ({ value: name, label: name }))}
							onchange={(value) => (kind!.icon = value)}
						/>
					</div>
				</div>

				<h3>Statuses</h3>
				<div class="statuses">
					<div class="status-head" aria-hidden="true">
						<span>Key</span>
						<span>Label</span>
						<span>Tone</span>
						<span></span>
					</div>
					{#each kind.statuses as status, index (status)}
						<div class="status-row">
							<input
								aria-label="Status id"
								value={status.id}
								oninput={(event) => {
									const id = event.currentTarget.value;
									if (kind?.defaultStatus === status.id) kind.defaultStatus = id;
									status.id = id;
								}}
								disabled={busy || savedStatuses.has(status)}
							/>
							<input
								aria-label="Status label"
								value={status.label}
								oninput={(event) => (status.label = event.currentTarget.value)}
								disabled={busy}
							/>
							<select
								aria-label="Status tone"
								value={status.tone}
								onchange={(event) => (status.tone = event.currentTarget.value)}
								disabled={busy}
							>
								{#each TONES as tone (tone)}
									<option value={tone}>{tone}</option>
								{/each}
							</select>
							<button
								type="button"
								class="remove"
								aria-label={`Remove status ${status.label}`}
								title={`Remove ${status.label}`}
								disabled={busy || kind.statuses.length <= 1}
								onclick={() => removeStatus(index)}
							>
								×
							</button>
						</div>
					{/each}
				</div>
				<div class="row">
					<Button onclick={addStatus} disabled={busy}>Add status</Button>
					<Select
						label="Default"
						value={kind.defaultStatus}
						options={kind.statuses.map((status) => ({
							value: status.id,
							label: status.label || status.id
						}))}
						onchange={(value) => (kind!.defaultStatus = value)}
					/>
				</div>

				{#if localError}<p class="form-error" role="alert">{localError}</p>{/if}
				{#if usedStatus && localError}<Button
						onclick={() => onFilter(kind!.slug, usedStatus ?? undefined)}
					>
						Show nodes using this status
					</Button>{/if}
				{#if statusError}
					<p class="form-error" role="alert">{statusError}</p>
					<Button onclick={() => onFilter(kind!.slug)}>Filter nodes</Button>
				{:else if error}
					<p class="form-error" role="alert">{error}</p>
				{/if}

				<div class="actions">
					{#if kind.original !== null}
						<Button
							variant="danger"
							onclick={() => askDelete('node', kind!.slug, kind!.label, nodeUse(kind!.slug))}
						>
							Delete kind
						</Button>
					{/if}
					<div class="spacer"></div>
					<Button type="submit" variant="primary" busy={saving || busy}>Save kind</Button>
				</div>
			</form>
		{/if}
	{:else}
		{#if !edge}<div class="kind-list">
				{#each graph.edgeKinds as item (item.slug)}
					{@const count = edgeUse(item.slug)}
					<button type="button" class="kind-row" onclick={() => editEdge(item.slug)}>
						<span class="line" class:dashed={item.style === 'dashed'} aria-hidden="true"></span>
						<span class="name">{item.label}</span>
						<span class="slug">{item.inverseLabel}</span>
						<span class="use">
							{count}
							{count === 1 ? 'edge' : 'edges'}
						</span>
					</button>
				{/each}
				<div class="list-actions">
					<Button onclick={addEdge}>Add edge kind</Button>
				</div>
			</div>
		{:else}
			<div class="editor-head">
				<Button onclick={backToEdges}>Back to edge kinds</Button>
				<span class="editor-badge">
					<span class="line" class:dashed={edge.style === 'dashed'} aria-hidden="true"></span>
					<span>{edge.label.trim() || 'New edge kind'}</span>
				</span>
			</div>
			<form
				class="editor"
				onsubmit={(event) => {
					event.preventDefault();
					void saveEdge();
				}}
			>
				<Field label="Label" id="edge-label">
					<input
						id="edge-label"
						value={edge.label}
						oninput={(event) => edgeLabelInput(event.currentTarget.value)}
						disabled={busy}
						placeholder="enables"
					/>
				</Field>
				<Field label="Inverse label" id="edge-inverse">
					<input
						id="edge-inverse"
						value={edge.inverseLabel}
						oninput={(event) => (edge!.inverseLabel = event.currentTarget.value)}
						disabled={busy}
						placeholder="enabled by"
					/>
				</Field>
				<div class="row">
					<Field label="Key" id="edge-slug">
						<input
							id="edge-slug"
							value={edge.slug}
							oninput={(event) => {
								touchedSlug = true;
								if (edge) edge.slug = event.currentTarget.value;
							}}
							disabled={busy || edge.original !== null}
						/>
					</Field>
					<Select
						label="Style"
						value={edge.style}
						options={[
							{ value: 'solid', label: 'Solid' },
							{ value: 'dashed', label: 'Dashed' }
						]}
						onchange={(value) => (edge!.style = value)}
					/>
				</div>

				{#if localError}<p class="form-error" role="alert">{localError}</p>{/if}
				{#if error}<p class="form-error" role="alert">{error}</p>{/if}

				<div class="actions">
					{#if edge.original !== null}
						<Button
							variant="danger"
							onclick={() => askDelete('edge', edge!.slug, edge!.label, edgeUse(edge!.slug))}
						>
							Delete edge kind
						</Button>
					{/if}
					<div class="spacer"></div>
					<Button type="submit" variant="primary" busy={saving || busy}>Save edge kind</Button>
				</div>
			</form>
		{/if}
	{/if}
</Panel>

<Confirm
	bind:open={confirmOpen}
	message={pending
		? pending.count > 0
			? `Delete "${pending.label}"? ${pending.count} ${pending.type === 'node' ? 'nodes' : 'edges'} still use it.`
			: `Delete "${pending.label}"?`
		: 'Delete?'}
	confirmLabel="Delete"
	onconfirm={() => void confirmDelete()}
/>

<style>
	.kind-list {
		display: flex;
		flex-direction: column;
		gap: var(--space-1);
	}

	.kind-row {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		align-items: center;
		gap: var(--space-2);
		min-height: var(--space-8);
		padding: 0 var(--space-2);
		border: var(--line) solid transparent;
		border-radius: var(--radius-m);
		background: none;
		color: var(--color-fg);
		font: inherit;
		text-align: left;
		cursor: default;
	}

	.kind-row:has(.slug) {
		grid-template-columns: auto minmax(0, 1fr) auto auto;
	}
	.kind-row:hover {
		background: var(--color-hover);
	}

	.name {
		overflow: hidden;
		font-size: var(--text-sm);
		font-weight: var(--weight-strong);
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.slug,
	.use {
		color: var(--color-fg-muted);
		font-size: var(--text-xs);
	}

	.use {
		font-variant-numeric: tabular-nums;
	}

	.line {
		width: var(--space-6);
		border-top: var(--line) solid var(--color-fg-muted);
	}

	.line.dashed {
		border-top-style: dashed;
	}

	.list-actions {
		padding-top: var(--space-2);
	}

	.editor-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
	}

	.editor-badge {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
		min-width: 0;
		color: var(--color-fg-muted);
		font-size: var(--text-xs);
		font-weight: var(--weight-strong);
	}

	.editor-badge span:last-child {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.editor {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
		padding-top: var(--space-4);
		border-top: var(--line) solid var(--color-rule);
	}

	.row {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
		gap: var(--space-3);
		align-items: end;
	}

	.icon-pick {
		display: flex;
		align-items: end;
		gap: var(--space-2);
		min-width: 0;
	}

	.icon-pick :global(.field) {
		flex: 1;
	}

	.icon-preview {
		display: grid;
		place-items: center;
		flex: none;
		width: var(--space-8);
		height: var(--space-8);
		border: var(--line) solid var(--color-rule);
		border-radius: var(--radius-field);
		background: var(--color-bg-inset);
		color: var(--color-fg-muted);
	}

	h3 {
		margin: var(--space-2) 0 0;
		font-size: var(--text-sm);
		font-weight: var(--weight-strong);
	}

	.statuses {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
	}

	.status-head,
	.status-row {
		display: grid;
		grid-template-columns: minmax(0, 0.85fr) minmax(0, 1.15fr) minmax(0, 0.95fr) var(--space-6);
		gap: var(--space-1);
		align-items: center;
	}

	.status-head {
		color: var(--color-fg-muted);
		font-size: var(--text-xs);
	}

	.status-row input,
	.status-row select {
		min-height: var(--space-6);
		padding: var(--space-1) var(--space-2);
		font-size: var(--text-xs);
	}

	.status-row select {
		padding-right: var(--space-1);
	}

	.remove {
		width: var(--space-6);
		height: var(--space-6);
		padding: 0;
		border: none;
		border-radius: var(--radius-field);
		background: none;
		color: var(--color-fg-muted);
		font-size: var(--text-md);
		cursor: default;
	}

	.remove:hover:not(:disabled) {
		background: var(--color-hover);
		color: var(--color-error);
	}

	.remove:disabled {
		opacity: 0.35;
	}

	.actions {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		padding-top: var(--space-3);
		border-top: var(--line) solid var(--color-rule);
	}

	.spacer {
		flex: 1;
	}
</style>
