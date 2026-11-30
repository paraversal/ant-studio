<script lang="ts">
	import { onDestroy, tick } from 'svelte';
	import Button from './Button.svelte';
	import Confirm from './Confirm.svelte';
	import Dot from './Dot.svelte';
	import Field from './Field.svelte';
	import { reduced } from '$kit/motion/mode.svelte.ts';
	import Panel from './Panel.svelte';
	import Select from './Select.svelte';
	import type { EdgeDto, EventDto, GraphDto } from '#lib/ipc/bindings';
	import {
		edgeCount,
		edgeKindOf,
		edgesForNode,
		kindOf,
		nodeByKey,
		stateDotTone,
		stateToneOf,
		statusLabel,
		uniqueNodeKey,
		type NodeDraft
	} from '#lib/graph/model';
	import { auditStamp, auditTooltip } from '#lib/graph/time';

	let {
		graph,
		draft = $bindable(),
		mode,
		busy = false,
		error = null,
		dirty = false,
		prerequisites = [],
		ancestors = [],
		history = [],
		openToken = 0,
		stampToken = 0,
		onclose,
		onsave,
		onautosave,
		ondelete,
		onlink,
		onunlink,
		onselect
	}: {
		graph: GraphDto;
		draft: NodeDraft;
		mode: 'create' | 'edit';
		busy?: boolean;
		error?: string | null;
		dirty?: boolean;
		prerequisites?: string[];
		ancestors?: string[];
		history?: EventDto[];
		openToken?: number;
		stampToken?: number;
		onclose: () => void;
		onsave: () => void;
		onautosave?: () => void | Promise<unknown>;
		ondelete: () => void;
		onlink: (target: string, kind: string, note: string) => Promise<boolean>;
		onunlink: (edge: EdgeDto) => void;
		onselect: (key: string) => void;
	} = $props();

	let titleInput: HTMLInputElement;
	let linkInput = $state<HTMLInputElement>();
	let localError = $state<string | null>(null);
	let confirmDelete = $state(false);
	let targetQuery = $state('');
	let target = $state<string | null>(null);
	let linkKind = $state('');
	let linkNote = $state('');
	let stamp = $state(false);
	let lastStamp = 0;
	let lastOpen = 0;
	let linking = $state(false);
	let saveTimer: ReturnType<typeof setTimeout> | null = null;

	function clearSaveTimer(): void {
		if (saveTimer !== null) {
			clearTimeout(saveTimer);
			saveTimer = null;
		}
	}

	function scheduleAutoSave(): void {
		if (mode !== 'edit') return;
		clearSaveTimer();
		if (!draft.title.trim()) return;
		saveTimer = setTimeout(() => {
			saveTimer = null;
			if (mode === 'edit' && dirty && draft.title.trim()) {
				void onautosave?.();
			}
		}, 500);
	}

	function flushAutoSave(): void {
		clearSaveTimer();
		if (mode !== 'edit') return;
		if (!draft.title.trim()) {
			localError = 'A title is required';
			return;
		}
		localError = null;
		if (dirty) void onautosave?.();
	}

	onDestroy(clearSaveTimer);

	const chosen = $derived(kindOf(graph, draft.kind));
	const selectedLinkKind = $derived(linkKind || graph.edgeKinds[0]?.slug || '');
	const edges = $derived(
		mode === 'edit' ? edgesForNode(graph, draft.key) : { outgoing: [], incoming: [] }
	);
	const links = $derived(edgeCount(graph, draft.key));
	const results = $derived(
		graph.nodes
			.filter((node) => node.key !== draft.key)
			.filter((node) => {
				const term = targetQuery.trim().toLowerCase();
				if (!term) return true;
				return node.title.toLowerCase().includes(term) || node.key.toLowerCase().includes(term);
			})
			.slice(0, 5)
	);

	$effect(() => {
		if (openToken === lastOpen) return;
		lastOpen = openToken;
		clearSaveTimer();
		linking = false;
		target = null;
		targetQuery = '';
		linkNote = '';
		localError = null;
		linkKind = '';
		void tick().then(() => titleInput?.focus());
	});

	$effect(() => {
		if (stampToken === 0 || stampToken === lastStamp) return;
		lastStamp = stampToken;
		if (reduced()) return;
		stamp = true;
		const timer = setTimeout(() => (stamp = false), 900);
		return () => clearTimeout(timer);
	});

	function titleChanged(value: string): void {
		draft.title = value;
		if (mode === 'create') {
			draft.key = uniqueNodeKey(value, new Set(graph.nodes.map((node) => node.key)));
		}
		localError = null;
		if (!value.trim() && mode === 'edit') clearSaveTimer();
		else scheduleAutoSave();
	}

	function setKind(slug: string): void {
		draft.kind = slug;
		const kind = kindOf(graph, slug);
		if (kind) draft.status = kind.defaultStatus;
		if (mode === 'edit') {
			clearSaveTimer();
			void tick().then(() => {
				if (draft.title.trim()) void onautosave?.();
			});
		}
	}

	function save(): void {
		clearSaveTimer();
		if (!draft.title.trim()) {
			localError = 'A title is required';
			titleInput?.focus();
			return;
		}
		localError = null;
		onsave();
	}

	function toggleLinking(): void {
		linking = !linking;
		if (linking) void tick().then(() => linkInput?.focus());
	}

	async function addLink(): Promise<void> {
		if (!target) return;
		if (!(await onlink(target, selectedLinkKind, linkNote))) return;
		linking = false;
		target = null;
		targetQuery = '';
		linkNote = '';
	}

	function pickTarget(key: string): void {
		target = key;
		targetQuery = nodeByKey(graph, key)?.title ?? key;
	}
</script>

<Panel
	title={mode === 'create' ? 'New node' : 'Node details'}
	label="Node"
	onclose={() => {
		if (confirmDelete) {
			confirmDelete = false;
			return;
		}
		clearSaveTimer();
		onclose();
	}}
>
	<Field
		label="Title"
		id="panel-title"
		error={localError ?? (error === 'A title is required' ? error : null)}
	>
		<input
			id="panel-title"
			bind:this={titleInput}
			value={draft.title}
			maxlength="200"
			aria-invalid={!!localError || error === 'A title is required'}
			placeholder="Node title"
			oninput={(event) => titleChanged(event.currentTarget.value)}
			onblur={() => {
				if (mode === 'edit') {
					const trimmed = draft.title.trim();
					if (trimmed) draft.title = trimmed;
					flushAutoSave();
				}
			}}
		/>
	</Field>

	<div class="row">
		<Select
			label="Kind"
			value={draft.kind}
			options={graph.kinds.map((kind) => ({ value: kind.slug, label: kind.label }))}
			onchange={setKind}
		/>
		<Select
			label="Status"
			value={draft.status}
			options={(chosen?.statuses ?? []).map((status) => ({
				value: status.id,
				label: status.label
			}))}
			onchange={(value) => {
				draft.status = value;
				if (mode === 'edit') {
					clearSaveTimer();
					void tick().then(() => {
						if (draft.title.trim()) void onautosave?.();
					});
				}
			}}
		/>
	</div>
	<div class="status-line">
		<span class="key">{draft.key}</span>
		{#if stamp}<span class="stamp" aria-label="Saved as done">✓</span>{/if}
	</div>

	<Field label="Body" id="panel-body">
		<textarea
			id="panel-body"
			bind:value={draft.body}
			rows="3"
			maxlength="20000"
			placeholder="Add a note…"
			oninput={() => scheduleAutoSave()}
			onblur={() => flushAutoSave()}></textarea>
	</Field>

	{#if mode === 'edit'}
		<section class="edges">
			{#if draft.kind === 'release' && ancestors.length}
				{@const indirect = ancestors.filter((key) => !prerequisites.includes(key))}
				<h3>Prerequisites</h3>
				<div class="prereqs">
					{#each prerequisites as key (key)}
						{@const item = nodeByKey(graph, key)}
						<div class="prereq-row">
							{#if item}<Dot tone={stateDotTone(stateToneOf(graph, item))} />{/if}
							<button type="button" class="other" onclick={() => onselect(key)}>
								{item?.title ?? key}
							</button>
							{#if item}<span class="prereq-status">{statusLabel(graph, item)}</span>{/if}
						</div>
					{/each}
				</div>
				{#if indirect.length}
					<details class="indirect">
						<summary>Indirect prerequisites · {indirect.length}</summary>
						<div class="prereqs">
							{#each indirect as key (key)}
								{@const item = nodeByKey(graph, key)}
								<div class="prereq-row">
									{#if item}<Dot tone={stateDotTone(stateToneOf(graph, item))} />{/if}
									<button type="button" class="other" onclick={() => onselect(key)}>
										{item?.title ?? key}
									</button>
									{#if item}<span class="prereq-status">{statusLabel(graph, item)}</span>{/if}
								</div>
							{/each}
						</div>
					</details>
				{/if}
			{/if}
			<div class="section-head">
				<h3>Links{links ? ` · ${links}` : ''}</h3>
				{#if graph.nodes.length > 1 && graph.edgeKinds.length}<Button onclick={toggleLinking}>
						{linking ? 'Cancel link' : 'Link node'}
					</Button>{/if}
			</div>
			{#if !links && !linking}<p class="muted">No links</p>{/if}
			{#each ['outgoing', 'incoming'] as direction}
				{@const outgoing = direction === 'outgoing'}
				{@const group = outgoing ? edges.outgoing : edges.incoming}
				{#if group.length}<h4>{outgoing ? 'Outgoing' : 'Incoming'}</h4>{/if}
				{#each group as edge (edge.id)}
					{@const key = outgoing ? edge.toKey : edge.fromKey}
					{@const other = nodeByKey(graph, key)?.title ?? key}
					{@const kind = edgeKindOf(graph, edge.kindSlug)}
					<div class="edge-row">
						<span class="edge-kind">
							{(outgoing ? kind?.label : kind?.inverseLabel) ?? edge.kindSlug}
						</span>
						<button type="button" class="other" onclick={() => onselect(key)}>{other}</button>
						<button
							type="button"
							class="unlink"
							disabled={busy}
							aria-label={`Unlink ${edge.kindSlug} ${other}`}
							title={`Unlink ${other}`}
							onclick={() => onunlink(edge)}
						>
							×
						</button>
						{#if edge.note}<span class="note">{edge.note}</span>{/if}
					</div>
				{/each}
			{/each}
			{#if linking}
				<form
					class="link-form"
					onsubmit={(event) => {
						event.preventDefault();
						addLink();
					}}
				>
					<input
						bind:this={linkInput}
						type="search"
						bind:value={targetQuery}
						placeholder="Find a node"
						aria-label="Find a node to link"
						oninput={() => (target = null)}
					/>
					{#if !target && targetQuery.trim()}
						{#if results.length > 0}
							<div class="results" role="listbox" aria-label="Node results">
								{#each results as node (node.key)}
									<button
										type="button"
										role="option"
										aria-selected={target === node.key}
										onclick={() => pickTarget(node.key)}
									>
										<span>{node.title}</span>
										<span class="muted">{node.key}</span>
									</button>
								{/each}
							</div>
						{:else}
							<p class="muted">No matching nodes</p>
						{/if}
					{/if}
					<div class="row">
						<Select
							label="Edge kind"
							value={selectedLinkKind}
							options={graph.edgeKinds.map((kind) => ({ value: kind.slug, label: kind.label }))}
							onchange={(value) => (linkKind = value)}
						/>
						<Field label="Note" id="link-note">
							<input id="link-note" bind:value={linkNote} placeholder="Optional" />
						</Field>
					</div>
					<div class="link-actions">
						{#if target}
							<span class="picked">→ {nodeByKey(graph, target)?.title ?? target}</span>
						{/if}
						<Button type="submit" disabled={!target || busy}>Add link</Button>
					</div>
				</form>{/if}
		</section>
		<section class="history" aria-label="Last changes">
			<h3>Last changes</h3>
			{#if history.length === 0}
				<p class="muted">No changes recorded</p>
			{:else}
				<ul class="history-list">
					{#each history.slice(0, 5) as event (event.id)}
						<li class="history-row">
							<span class="history-summary">{event.summary}</span>
							<span class="history-meta" title={auditTooltip(event.at)}>
								{event.actor} · {event.action} · {auditStamp(event.at)}
							</span>
						</li>
					{/each}
				</ul>
			{/if}
		</section>
	{/if}

	{#if error && error !== 'A title is required'}<p class="form-error" role="alert">{error}</p>{/if}

	{#snippet footer()}
		{#if mode === 'edit'}
			<Button variant="danger" onclick={() => (confirmDelete = true)}>Delete</Button>
			<div class="spacer"></div>
			{#if busy || (dirty && draft.title.trim())}
				<span class="muted">Saving…</span>
			{:else if !dirty}
				<span class="muted">Saved</span>
			{/if}
		{:else}
			<div class="spacer"></div>
			{#if dirty}<span class="muted">Unsaved changes</span>{/if}
			<Button variant="primary" {busy} shortcut="mod+enter" onclick={save}>Save</Button>
		{/if}
	{/snippet}
</Panel>

<Confirm
	bind:open={confirmDelete}
	message={mode === 'edit' && links > 0
		? `Delete "${draft.title}" and its ${links} edges?`
		: `Delete "${draft.title}"?`}
	confirmLabel="Delete"
	onconfirm={ondelete}
/>

<style>
	.row {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
		gap: var(--space-3);
	}

	.status-line {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		margin-top: calc(-1 * var(--space-2));
		color: var(--color-fg-muted);
		font-size: var(--text-xs);
	}

	.section-head {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: var(--space-2);
	}

	.prereqs {
		display: flex;
		flex-direction: column;
		gap: var(--space-1);
	}

	.prereq-row {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		min-width: 0;
		font-size: var(--text-xs);
	}

	.prereq-status {
		margin-left: auto;
		color: var(--color-fg-muted);
		font-size: var(--text-xs);
		white-space: nowrap;
	}

	.indirect {
		margin-bottom: var(--space-1);
	}

	.indirect summary {
		color: var(--color-fg-muted);
		font-size: var(--text-xs);
		cursor: default;
		padding: var(--space-1) 0;
	}

	.indirect summary:hover {
		color: var(--color-fg);
	}

	.indirect .prereqs {
		padding-top: var(--space-1);
	}

	.key {
		color: var(--color-fg-muted);
	}

	.stamp {
		color: var(--color-success);
		font-size: var(--text-md);
		font-weight: var(--weight-strong);
		animation: stamp var(--motion-slow) var(--ease-out);
	}

	@keyframes stamp {
		from {
			opacity: 0;
			transform: scale(1.6) rotate(-12deg);
		}
		to {
			opacity: 1;
			transform: scale(1) rotate(0);
		}
	}

	:global(:root[data-motion='reduced']) .stamp {
		animation: none;
	}

	h3,
	h4 {
		margin: 0;
		font-size: var(--text-sm);
		font-weight: var(--weight-strong);
	}

	h4 {
		color: var(--color-fg-muted);
		font-size: var(--text-xs);
	}

	.edges,
	.history {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
		padding-top: var(--space-3);
		border-top: var(--line) solid var(--color-rule);
	}

	.history-list {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.history-row {
		display: flex;
		flex-direction: column;
		gap: var(--space-1);
		padding-bottom: var(--space-2);
		border-bottom: var(--line) solid var(--color-rule);
		font-size: var(--text-xs);
	}

	.history-row:last-child {
		padding-bottom: 0;
		border-bottom: none;
	}

	.history-summary {
		color: var(--color-fg);
		overflow-wrap: anywhere;
	}

	.history-meta {
		color: var(--color-fg-muted);
	}

	.muted {
		margin: 0;
		color: var(--color-fg-muted);
		font-size: var(--text-xs);
	}

	.edge-row {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		align-items: center;
		gap: var(--space-1) var(--space-2);
		padding: var(--space-1) 0;
		border-bottom: var(--line) solid var(--color-rule);
		font-size: var(--text-xs);
	}

	.edge-kind {
		color: var(--color-fg-muted);
		white-space: nowrap;
	}

	.other {
		min-width: 0;
		padding: 0;
		border: none;
		border-radius: var(--radius-s);
		background: none;
		color: var(--color-link);
		font: inherit;
		text-align: left;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		cursor: default;
	}

	.other:hover {
		text-decoration: underline;
	}

	.note {
		grid-column: 2 / -1;
		color: var(--color-fg-muted);
		overflow-wrap: anywhere;
	}

	.unlink {
		display: inline-grid;
		place-items: center;
		width: var(--space-6);
		height: var(--space-6);
		padding: 0;
		border: none;
		border-radius: var(--radius-field);
		background: none;
		color: var(--color-fg-muted);
		font-size: var(--text-sm);
		cursor: default;
	}

	.unlink:hover:not(:disabled) {
		background: var(--color-hover);
		color: var(--color-error);
	}

	.link-form {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
		padding-top: var(--space-3);
	}

	.results {
		display: flex;
		flex-direction: column;
		border: var(--line) solid var(--color-border);
		border-radius: var(--radius-field);
		background: var(--color-surface-raised);
	}

	.results button {
		display: flex;
		justify-content: space-between;
		gap: var(--space-2);
		padding: var(--space-2);
		border: none;
		border-bottom: var(--line) solid var(--color-rule);
		background: none;
		color: var(--color-fg);
		font: inherit;
		font-size: var(--text-xs);
		text-align: left;
		cursor: default;
	}

	.results button:last-child {
		border-bottom: none;
	}

	.results button:hover {
		background: var(--color-hover);
	}

	.link-actions {
		display: flex;
		align-items: center;
		gap: var(--space-2);
	}

	.picked {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		color: var(--color-fg-muted);
		font-size: var(--text-xs);
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.spacer {
		flex: 1;
	}

	textarea {
		resize: vertical;
		min-height: var(--space-16);
	}
</style>
