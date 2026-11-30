<script lang="ts">
	import AppShell from '$components/AppShell.svelte';
	import Badge from '$components/Badge.svelte';
	import Button from '$components/Button.svelte';
	import Check from '$components/Check.svelte';
	import Chip from '$components/Chip.svelte';
	import CommandPalette from '$components/CommandPalette.svelte';
	import Confirm from '$components/Confirm.svelte';
	import ContextMenu from '$components/ContextMenu.svelte';
	import Dot from '$components/Dot.svelte';
	import DropOverlay from '$components/DropOverlay.svelte';
	import EmptyState from '$components/EmptyState.svelte';
	import Field from '$components/Field.svelte';
	import IconButton from '$components/IconButton.svelte';
	import Kbd from '$components/Kbd.svelte';
	import KindIcon from '$components/KindIcon.svelte';
	import NumberField from '$components/NumberField.svelte';
	import Panel from '$components/Panel.svelte';
	import Progress from '$components/Progress.svelte';
	import SearchField from '$components/SearchField.svelte';
	import Segmented from '$components/Segmented.svelte';
	import Select from '$components/Select.svelte';
	import Sheet from '$components/Sheet.svelte';
	import ShortcutsDialog from '$components/ShortcutsDialog.svelte';
	import Sidebar from '$components/Sidebar.svelte';
	import TabBar from '$components/TabBar.svelte';
	import Skeleton from '$components/Skeleton.svelte';
	import Switch from '$components/Switch.svelte';
	import Table from '$components/Table.svelte';
	import TextField from '$components/TextField.svelte';
	import Toasts from '$components/Toasts.svelte';
	import Tooltip from '$components/Tooltip.svelte';
	import VirtualList from '$components/VirtualList.svelte';
	import { showToast } from '$kit/ui/toasts.svelte.ts';
	import { detectPlatform, formatShortcut } from '$kit/desktop/shortcuts.ts';

	let text = $state('Notes for Saturday');
	let amount = $state(123456);
	let number = $state(8);
	let choice = $state<'all' | 'open' | 'done'>('all');
	let view = $state<'list' | 'grid'>('list');
	let page = $state<'projects' | 'settings'>('projects');
	let query = $state('');
	let selected = $state(true);
	let switched = $state(true);
	let country = $state('NL');
	let sheetOpen = $state(false);
	let paletteOpen = $state(false);
	let shortcutsOpen = $state(false);
	let confirmOpen = $state(false);
	let panelOpen = $state(true);
	let dropActive = $state(false);
	let deleteAnchor = $state<HTMLButtonElement | null>(null);

	const rows = [
		{ id: 1, name: 'Paper', count: 12, group: 'Studio' },
		{ id: 2, name: 'Ink', count: 3, group: 'Studio' },
		{ id: 3, name: 'Coffee', count: 9, group: 'Kitchen' }
	];
	const tableColumns = [
		{ key: 'name', label: 'Row', sortable: true },
		{ key: 'count', label: 'Count', align: 'right' as const, sortable: true, width: '120px' }
	];
	const commands = [
		{
			id: 'projects',
			label: 'Go to projects',
			group: 'Go',
			shortcut: 'mod+1',
			run: () => (page = 'projects')
		},
		{
			id: 'settings',
			label: 'Open settings',
			group: 'Go',
			shortcut: 'mod+2',
			run: () => (page = 'settings')
		},
		{
			id: 'add',
			label: 'Add a row',
			group: 'Actions',
			shortcut: 'mod+n',
			run: () => showToast('Add a row', { tone: 'info' })
		}
	];
	const plat = detectPlatform();
	const shortcuts = [
		{
			scope: 'global',
			rows: [
				{ keys: formatShortcut('mod+k', plat), label: 'Command palette' },
				{ keys: formatShortcut('mod+/', plat), label: 'Keyboard' }
			]
		},
		{
			scope: 'screen',
			rows: [
				{ keys: formatShortcut('mod+1', plat), label: 'Projects' },
				{ keys: formatShortcut('mod+2', plat), label: 'Settings' }
			]
		}
	];
</script>

{#snippet virtualRow(item: string)}
	<span>{item}</span>
{/snippet}

{#snippet tabIcon()}
	<span class="tab-icon" aria-hidden="true"></span>
{/snippet}

<div class="board">
	<header>
		<h1>Components</h1>
	</header>

	<section>
		<h2>Actions</h2>
		<div class="row">
			<Button variant="primary">Primary</Button>
			<Button>Secondary</Button>
			<Button variant="danger">Delete</Button>
			<Button busy>Saving</Button>
			<Button disabled>Disabled</Button>
			<Button shortcut="mod+enter">Save</Button>
			<IconButton label="Close dialog"><span aria-hidden="true">×</span></IconButton>
			<Tooltip label="A tooltip after a short delay"><Button>Hover me</Button></Tooltip>
			<Kbd spec="mod+shift+k" />
		</div>
	</section>

	<section>
		<h2>Fields</h2>
		<div class="grid">
			<TextField label="Name" value={text} oncommit={(value) => (text = value)} />
			<NumberField label="Amount" value={amount} oncommit={(value) => (amount = value ?? 0)} />
			<NumberField
				label="Count"
				integer
				value={number}
				oncommit={(value) => (number = value ?? 0)}
			/>
			<Select
				label="Country"
				value={country}
				options={[
					{ value: 'NL', label: 'Netherlands' },
					{ value: 'DE', label: 'Germany' }
				]}
				onchange={(value) => (country = value)}
			/>
			<Field label="Field with a hint" hint="A hint carries data, not an explanation">
				<input value="A value" aria-label="Field with a hint" />
			</Field>
			<Field label="Field with an error" error="Use a shorter name.">
				<input value="A value that is too long" aria-label="Field with an error" />
			</Field>
			<SearchField label="Search" value={query} oninput={(value) => (query = value)} />
			<div>
				<Check label="Checkbox" checked={selected} onchange={(value) => (selected = value)} />
				<Check label="Round" checked={selected} round onchange={(value) => (selected = value)} />
				<Check checked={selected} onchange={(value) => (selected = value)} />
			</div>
			<div>
				<Switch label="Switch" checked={switched} onchange={(value) => (switched = value)} />
			</div>
		</div>
	</section>

	<section>
		<h2>Choices</h2>
		<div class="row">
			<Segmented
				label="Filter"
				bind:value={choice}
				options={[
					{ value: 'all', label: 'All' },
					{ value: 'open', label: 'Open' },
					{ value: 'done', label: 'Done' }
				]}
			/>
			<Segmented
				label="View"
				variant="tabs"
				bind:value={view}
				options={[
					{ value: 'list', label: 'List' },
					{ value: 'grid', label: 'Grid' }
				]}
			/>
			<Chip label="All" count={12} active={choice === 'all'} onclick={() => (choice = 'all')} />
			<Chip label="Open" count={4} active={choice === 'open'} onclick={() => (choice = 'open')} />
			<Badge variant="count" count={4} />
			<Badge variant="warning" count={2} />
			<span class="dot-line"><Dot tone="success" label="Ready" /> Ready</span>
			<span class="dot-line"><Dot tone="warning" label="Needs attention" /> Needs attention</span>
		</div>
	</section>

	<section>
		<h2>Workspace</h2>
		<div class="workspace-sample">
			<div class="graph-sample" aria-label="Dependency flow sample">
				<svg class="sample-edges" viewBox="0 0 620 260" aria-hidden="true">
					<path class="hard" d="M140 58 L310 120" />
					<path class="hard highlighted" d="M420 140 L510 214" />
					<path class="hard highlighted" d="M140 58 L510 214" />
					<path class="soft" d="M310 170 L310 120" />
				</svg>
				<div class="sample-node" style:left="30px" style:top="16px">
					<span class="kind-line"><KindIcon name="list-checks" /> Task</span>
					<strong>Export JSON</strong>
					<span class="status-line"><Dot tone="info" /> Doing</span>
				</div>
				<div class="sample-node" style:left="290px" style:top="80px">
					<span class="kind-line"><KindIcon name="flag" /> Milestone</span>
					<strong>v2 schema</strong>
					<span class="status-line"><Dot tone="info" /> Active</span>
				</div>
				<div class="sample-node" style:left="290px" style:top="180px">
					<span class="kind-line"><KindIcon name="shield-check" /> Gate</span>
					<strong>Data migration</strong>
					<span class="status-line"><Dot tone="warning" /> Open</span>
				</div>
				<div class="sample-node selected" style:left="500px" style:top="196px">
					<span class="kind-line"><KindIcon name="package" /> Release</span>
					<strong>v2 beta</strong>
					<span class="status-line"><Dot /> Planned</span>
				</div>
				<span class="sample-caption">Unlinked 0</span>
			</div>
			<div class="list-sample">
				<div class="list-head">
					<span>Title</span><span>Kind</span><span>Status</span><span>Edges</span>
				</div>
				<div class="list-row">
					<span>v2 schema</span><span>Milestone</span><span>Active</span><span>3</span>
				</div>
				<div class="list-row selected">
					<span>v2 beta</span><span>Release</span><span>Pulled</span><span>2</span>
				</div>
				<div class="list-row">
					<span>Data migration</span><span>Gate</span><span>Open</span><span>1</span>
				</div>
			</div>
			<div class="kinds-sample">
				<h3>Kinds</h3>
				<div class="kind-row">
					<KindIcon name="flask-conical" /> Spike
					<span>question · exploring · answered · abandoned</span>
				</div>
				<div class="kind-row">
					<KindIcon name="scale" /> Decision <span>proposed · accepted · rejected</span>
				</div>
				<div class="kind-row edge">
					<span class="solid"></span> depends on <span>required by</span>
				</div>
				<div class="kind-row edge">
					<span class="dashed"></span> informs <span>informed by</span>
				</div>
			</div>
		</div>
	</section>

	<section>
		<h2>Table</h2>
		<Table
			columns={tableColumns}
			{rows}
			groupBy={(row) => String(row.group ?? '')}
			rowKey={(row) => Number(row.id)}
			selectedKey={1}
			onselect={() => showToast('Selected')}
		/>
	</section>

	<section>
		<h2>Long lists</h2>
		<VirtualList
			items={Array.from({ length: 100 }, (_, index) => `Row ${index + 1}`)}
			row={virtualRow}
		/>
	</section>

	<section>
		<h2>Menus</h2>
		<div class="row">
			<ContextMenu
				items={[
					{ label: 'Rename', shortcut: 'F2', run: () => showToast('Rename') },
					{ label: 'Duplicate', run: () => showToast('Duplicate') },
					{ label: 'Delete', run: () => showToast('Delete', { tone: 'problem' }) }
				]}
			>
				<Button>Right-click this</Button>
			</ContextMenu>
			<Button onclick={() => (paletteOpen = true)}>Command palette <Kbd spec="mod+k" /></Button>
			<Button onclick={() => (shortcutsOpen = true)}>Keyboard <Kbd spec="mod+/" /></Button>
		</div>
	</section>

	<section>
		<h2>Overlays</h2>
		<div class="row">
			<Button onclick={() => (sheetOpen = true)}>Open sheet</Button>
			<button
				bind:this={deleteAnchor}
				type="button"
				class="plain-button"
				onclick={() => (confirmOpen = true)}
			>
				Delete an item
			</button>
			<Confirm
				open={confirmOpen}
				message="Delete this item?"
				anchor={deleteAnchor}
				onconfirm={() =>
					showToast('Deleted', {
						tone: 'done',
						action: { label: 'Undo', run: () => showToast('Restored') }
					})}
				oncancel={() => (confirmOpen = false)}
			/>
			<Button
				onclick={() =>
					showToast('Saved', {
						tone: 'done',
						action: { label: 'Undo', run: () => showToast('Undone') }
					})}
			>
				Show a toast
			</Button>
			<Button onclick={() => (dropActive = !dropActive)}>Drop overlay</Button>
		</div>
	</section>

	<section>
		<h2>Feedback</h2>
		<div class="stack">
			<Progress value={62} label="Progress" />
			<Progress
				label="Parts"
				max={12}
				segments={[
					{ value: 5, color: 'var(--color-series-1)', label: 'Five' },
					{ value: 4, color: 'var(--color-series-2)', label: 'Four' },
					{ value: 3, color: 'var(--color-series-3)', label: 'Three' }
				]}
			/>
			<Skeleton lines={3} />
			<EmptyState title="No files yet">
				{#snippet action()}
					<Button variant="primary">Add a file</Button>
				{/snippet}
			</EmptyState>
		</div>
	</section>

	<section>
		<h2>App shell</h2>
		<div class="shell-sample">
			<AppShell>
				{#snippet sidebar()}
					<Sidebar
						brand="Example"
						current={page === 'projects' ? '/' : '/settings'}
						items={[
							{ href: '/', label: 'Projects', count: 3, shortcut: 'mod+1' },
							{ href: '/settings', label: 'Settings', shortcut: 'mod+2' }
						]}
					/>
				{/snippet}
				<div class="shell-content">
					<Segmented
						label="Page"
						bind:value={page}
						options={[
							{ value: 'projects', label: 'Projects' },
							{ value: 'settings', label: 'Settings' }
						]}
					/>
					<Button onclick={() => (panelOpen = !panelOpen)}>Toggle panel</Button>
				</div>
				{#snippet panel()}
					{#if panelOpen}
						<Panel title="Project" onclose={() => (panelOpen = false)}>
							<TextField label="Name" value={text} oncommit={(value) => (text = value)} />
							{#snippet footer()}
								<Button variant="primary" shortcut="mod+enter">Save</Button>
							{/snippet}
						</Panel>
					{/if}
				{/snippet}
			</AppShell>
		</div>
	</section>
	<section>
		<h2>Phone bar</h2>
		<div class="bar-sample">
			<TabBar
				current="/"
				items={[
					{ href: '/', label: 'Projects', icon: tabIcon, count: 3 },
					{ href: '/settings', label: 'Settings', icon: tabIcon }
				]}
			/>
		</div>
	</section>
</div>

<Sheet bind:open={sheetOpen} title="A sheet">A sheet is for a small, self-contained task.</Sheet>
<CommandPalette bind:open={paletteOpen} {commands} />
<ShortcutsDialog bind:open={shortcutsOpen} groups={shortcuts} />
<Toasts />
<DropOverlay active={dropActive} label="Drop a file to add it" />

<style>
	.board {
		display: flex;
		flex-direction: column;
		gap: var(--space-8);
		padding: var(--space-6);
		color: var(--color-fg);
	}

	header {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
	}

	h1 {
		margin: 0;
		font-size: var(--text-xl);
		font-weight: var(--weight-strong);
		line-height: var(--leading-tight);
	}

	h2 {
		margin: 0 0 var(--space-4);
		font-size: var(--text-lg);
		font-weight: var(--weight-strong);
		line-height: var(--leading-tight);
	}

	section {
		padding-top: var(--space-6);
		border-top: var(--line) solid var(--color-border);
	}

	.row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-3);
	}

	.grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(calc(var(--space-16) * 3.5), 1fr));
		gap: var(--space-4);
		align-items: start;
	}

	.stack {
		display: flex;
		flex-direction: column;
		gap: var(--space-5);
		max-width: calc(var(--space-16) * 12);
	}

	.dot-line {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		color: var(--color-fg-muted);
		font-size: var(--text-sm);
	}

	.plain-button {
		padding: 0;
		border: none;
		background: none;
		color: var(--color-error);
		font-size: var(--text-sm);
		cursor: default;
	}

	.shell-sample {
		height: calc(var(--space-16) * 8);
		overflow: hidden;
		border: var(--line) solid var(--color-border);
		border-radius: var(--radius-m);
	}

	.bar-sample {
		max-width: calc(var(--space-16) * 6.5);
		border: var(--line) solid var(--color-border);
		border-radius: var(--radius-m);
		overflow: hidden;
	}

	.tab-icon {
		display: block;
		width: var(--space-4);
		height: var(--space-4);
		border: var(--line) solid currentColor;
		border-radius: var(--radius-s);
	}

	.shell-sample :global(.shell) {
		height: 100%;
	}

	.shell-content {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--space-4);
	}
	.workspace-sample {
		display: grid;
		grid-template-columns: minmax(0, 1.6fr) minmax(0, 1fr);
		gap: var(--space-4);
	}

	.graph-sample {
		position: relative;
		min-height: calc(var(--space-16) * 5);
		border: var(--line) solid var(--color-border);
		border-radius: var(--radius-m);
		background: var(--color-bg-inset);
	}

	.sample-edges {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
	}

	.sample-edges path {
		fill: none;
		stroke: var(--color-border);
		stroke-width: 1;
	}

	.sample-edges .highlighted {
		stroke: var(--color-accent);
		stroke-width: 2;
	}

	.sample-edges .soft {
		stroke-dasharray: 5 5;
	}

	.sample-node {
		position: absolute;
		display: flex;
		flex-direction: column;
		gap: var(--space-1);
		width: calc(var(--space-16) * 2.5);
		padding: var(--space-2) var(--space-3);
		border: var(--line) solid var(--color-border);
		border-radius: var(--radius-l);
		background: var(--color-surface);
		font-size: var(--text-sm);
	}

	.sample-node.selected {
		border-color: var(--color-accent);
		outline: var(--focus-width) solid var(--color-accent);
		outline-offset: var(--line);
	}

	.sample-node strong {
		font-size: var(--text-md);
		font-weight: var(--weight-strong);
		line-height: var(--leading-tight);
	}

	.kind-line,
	.status-line {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
		color: var(--color-fg-muted);
		font-size: var(--text-xs);
	}

	.sample-caption {
		position: absolute;
		left: var(--space-3);
		bottom: var(--space-2);
		color: var(--color-fg-subtle);
		font-size: var(--text-xs);
	}

	.list-sample {
		display: flex;
		flex-direction: column;
		border: var(--line) solid var(--color-border);
		border-radius: var(--radius-m);
		overflow: hidden;
		font-size: var(--text-xs);
	}

	.list-head,
	.list-row {
		display: grid;
		grid-template-columns: minmax(0, 2fr) minmax(0, 1fr) minmax(0, 1fr) auto;
		gap: var(--space-2);
		padding: var(--space-2) var(--space-3);
		border-bottom: var(--line) solid var(--color-border);
	}

	.list-head {
		background: var(--color-bg-inset);
		color: var(--color-fg-muted);
		font-weight: var(--weight-strong);
	}

	.list-row:last-child {
		border-bottom: none;
	}

	.list-row.selected {
		background: var(--color-selection);
	}

	.kinds-sample {
		grid-column: 1 / -1;
		display: flex;
		flex-direction: column;
		gap: var(--space-1);
		padding: var(--space-3);
		border: var(--line) solid var(--color-border);
		border-radius: var(--radius-m);
	}

	.kinds-sample h3 {
		margin: 0 0 var(--space-1);
		font-size: var(--text-sm);
	}

	.kind-row {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		min-height: var(--space-6);
		font-size: var(--text-xs);
	}

	.kind-row span:last-child {
		margin-left: auto;
		color: var(--color-fg-muted);
	}

	.kind-row.edge .solid,
	.kind-row.edge .dashed {
		width: var(--space-6);
		border-top: var(--line) solid var(--color-fg-muted);
	}

	.kind-row.edge .dashed {
		border-top-style: dashed;
	}

	@media (max-width: 900px) {
		.workspace-sample {
			grid-template-columns: minmax(0, 1fr);
		}
	}
</style>
