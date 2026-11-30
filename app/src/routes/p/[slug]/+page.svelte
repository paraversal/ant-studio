<script lang="ts">
	import { onMount, tick, untrack } from 'svelte';
	import { beforeNavigate, goto } from '$app/navigation';
	import { page } from '$app/state';
	import Button from '$components/Button.svelte';
	import EmptyState from '$components/EmptyState.svelte';
	import Field from '$components/Field.svelte';
	import GraphCanvas from '$components/GraphCanvas.svelte';
	import KindIcon from '$components/KindIcon.svelte';
	import KindsPanel from '$components/KindsPanel.svelte';
	import NodePanel from '$components/NodePanel.svelte';
	import ProjectFilters from '$components/ProjectFilters.svelte';
	import Select from '$components/Select.svelte';
	import Sheet from '$components/Sheet.svelte';
	import Segmented from '$components/Segmented.svelte';
	import ShortcutsDialog from '$components/ShortcutsDialog.svelte';
	import Skeleton from '$components/Skeleton.svelte';
	import Confirm from '$components/Confirm.svelte';
	import Dot from '$components/Dot.svelte';
	import { showToast } from '$kit/ui/toasts.svelte.ts';
	import { detectPlatform, formatShortcut, isEditableTarget } from '$kit/desktop/shortcuts.ts';
	import { api } from '#lib/ipc/api';
	import { errorText, setPaletteProject } from '#lib/state.svelte';
	import type { EdgeDto, EventDto, GraphDto, StatusDto } from '#lib/ipc/bindings';
	import { auditStamp, auditTooltip } from '#lib/graph/time';
	import { reloadDecision } from '#lib/graph/live';
	import { layoutGraph } from '#lib/graph/layout';
	import {
		draftFrom,
		edgeCount,
		emptyFilter,
		kindLabel,
		matches,
		newDraft,
		nodeByKey,
		signature,
		sortNodes,
		stateDotTone,
		stateToneOf,
		statusLabel,
		toneOf,
		type Filter,
		type NodeDraft,
		type SortKey
	} from '#lib/graph/model';
	import type { EdgeKindDraft, KindDraft } from '#lib/graph/kinds';

	type Pending =
		| { kind: 'select'; key: string }
		| { kind: 'close' }
		| { kind: 'new' }
		| { kind: 'kinds' }
		| { kind: 'navigate'; url: URL };

	let slug = $state('');
	let started = '';
	let graph = $state<GraphDto | null>(null);
	let loading = $state(true);
	let loadError = $state<string | null>(null);
	let view = $state<'graph' | 'list'>('graph');
	let layoutMode = $state<'flow' | 'free'>('flow');
	let filter = $state<Filter>(emptyFilter());
	let sortKey = $state<SortKey | null>(null);
	let sortDir = $state<'asc' | 'desc'>('asc');
	let selectedKey = $state<string | null>(null);
	let lastSelected = $state('');
	let panel = $state<'node' | 'kinds' | null>(null);
	let mode = $state<'create' | 'edit'>('edit');
	let draft = $state<NodeDraft | null>(null);
	let baseline = $state('');
	let openToken = $state(0);
	let stampToken = $state(0);
	let nodeBusy = $state(false);
	let nodeError = $state<string | null>(null);
	let kindsBusy = $state(false);
	let kindsError = $state<string | null>(null);
	let changed = $state(false);
	let fitToken = $state(0);
	let tidyOpen = $state(false);
	let tidying = $state(false);
	let linkMode = $state(false);
	let linkSource = $state<string | null>(null);
	let linkTarget = $state<string | null>(null);
	let linkOpen = $state(false);
	let linkKind = $state('');
	let linkNote = $state('');
	let linkBusy = $state(false);
	let pending = $state<Pending | null>(null);
	let switchOpen = $state(false);
	let shortcutsOpen = $state(false);
	let recentOpen = $state(false);
	let projectHistory = $state<EventDto[]>([]);
	let nodeHistory = $state<EventDto[]>([]);
	let ignore = false;
	let activeSave: Promise<boolean> | null = null;
	beforeNavigate((nav) => {
		if (!dirty || nav.to?.url.pathname === page.url.pathname) return;
		nav.cancel();
		if (nav.willUnload || !nav.to) return;
		const targetUrl = nav.to.url;
		if (mode === 'edit' && draft?.title.trim()) {
			void flushNodeSave().then((ok) => {
				if (ok || !dirty) {
					closeNow(false);
					void goto(targetUrl);
				} else {
					pending = { kind: 'navigate', url: targetUrl };
					switchOpen = true;
				}
			});
			return;
		}
		pending = { kind: 'navigate', url: targetUrl };
		switchOpen = true;
	});

	const dirty = $derived(panel === 'node' && draft !== null && signature(draft) !== baseline);
	const focusKey = $derived(
		graph && selectedKey && nodeByKey(graph, selectedKey)?.kindSlug === 'release'
			? selectedKey
			: null
	);
	const cascade = $derived(
		graph
			? layoutGraph(
					{
						nodes: graph.nodes,
						edges: graph.edges,
						kinds: graph.kinds,
						edgeKinds: graph.edgeKinds,
						free: layoutMode === 'free'
					},
					focusKey
				)
			: null
	);
	const positions = $derived(cascade?.positions ?? {});
	const pathKeys = $derived(cascade && focusKey ? [...cascade.path, focusKey] : []);
	const visible = $derived.by(() => {
		const current = graph;
		if (!current) return new Set<string>();
		return new Set(
			current.nodes.filter((node) => matches(node, filter, current)).map((node) => node.key)
		);
	});
	const visibleCount = $derived(visible.size);
	const rows = $derived(
		graph
			? sortNodes(
					graph,
					graph.nodes.filter((node) => visible.has(node.key)),
					sortKey,
					sortDir
				)
			: []
	);
	const project = $derived(graph?.project ?? null);
	const linkFromTitle = $derived(
		graph && linkSource ? (nodeByKey(graph, linkSource)?.title ?? linkSource) : ''
	);
	const linkToTitle = $derived(
		graph && linkTarget ? (nodeByKey(graph, linkTarget)?.title ?? linkTarget) : ''
	);

	$effect(() => {
		const next = page.params.slug;
		if (!next || next === started) return;
		started = next;
		slug = next;
		view = 'graph';
		layoutMode = localStorage.getItem(`ant:layout:${next}`) === 'free' ? 'free' : 'flow';
		cancelLink();
		switchOpen = false;
		pending = null;
		lastSelected = '';
		filter = emptyFilter();
		sortKey = null;
		sortDir = 'asc';
		selectedKey = null;
		panel = null;
		draft = null;
		changed = false;
		loadError = null;
		loading = true;
		graph = null;
		void loadGraph(true);
	});

	onMount(() => {
		const external = (event: Event): void => {
			if (ignore || !graph) return;
			const version = (event as CustomEvent<number>).detail;
			if (version != null && reloadDecision(graph.version, version, dirty) === 'ignore') return;
			void externalChange();
		};
		const onNewNode = (): void => requestNew();
		const onOpenKinds = (): void => requestKinds();
		window.addEventListener('ant:data-changed', external);
		window.addEventListener('ant:new-node', onNewNode);
		window.addEventListener('ant:open-kinds', onOpenKinds);
		const keyboard = (event: KeyboardEvent): void => onKeydown(event);
		window.addEventListener('keydown', keyboard, { capture: true });
		return () => {
			setPaletteProject(null);
			window.removeEventListener('ant:data-changed', external);
			window.removeEventListener('ant:new-node', onNewNode);
			window.removeEventListener('ant:open-kinds', onOpenKinds);
			window.removeEventListener('keydown', keyboard, { capture: true });
		};
	});

	$effect(() => {
		setPaletteProject(graph);
	});

	$effect(() => {
		if (!graph || panel !== 'node' || mode !== 'edit' || !selectedKey) {
			nodeHistory = [];
			return;
		}
		const targetSlug = slug;
		const targetKey = selectedKey;
		void graph.version;
		void api
			.nodeEvents(targetSlug, targetKey, 5)
			.then((events) => {
				if (slug === targetSlug && selectedKey === targetKey) nodeHistory = events;
			})
			.catch(() => {
				if (slug === targetSlug && selectedKey === targetKey) nodeHistory = [];
			});
	});

	$effect(() => {
		if (!recentOpen || !graph) return;
		const targetSlug = slug;
		void graph.version;
		void loadProjectHistory(targetSlug);
	});

	$effect(() => {
		const requested = page.url.searchParams.get('node');
		const currentSelected = untrack(() => selectedKey);
		if (!requested || !graph || requested === currentSelected) return;
		if (graph.nodes.some((node) => node.key === requested)) {
			openNode(requested, false);
		} else {
			void handleStaleNode(requested);
		}
	});

	async function loadProjectHistory(targetSlug: string): Promise<void> {
		try {
			const events = await api.events(targetSlug, 20);
			if (slug === targetSlug) projectHistory = events;
		} catch {
			if (slug === targetSlug) projectHistory = [];
		}
	}

	async function handleStaleNode(key: string): Promise<void> {
		showToast(`Node "${key}" was not found`, { tone: 'problem' });
		const url = new URL(page.url.href);
		url.searchParams.delete('node');
		await goto(url.pathname + url.search, { replaceState: true });
		await loadGraph(false);
	}

	async function loadGraph(initial: boolean): Promise<void> {
		if (!slug) return;
		const requested = slug;
		try {
			const next = await api.graph(requested);
			if (slug !== requested) return;
			applyGraph(next, initial);
			loadError = null;
		} catch (cause) {
			if (requested === slug) loadError = errorText(cause);
		} finally {
			if (requested === slug) loading = false;
		}
	}

	function applyGraph(next: GraphDto, initial = false): void {
		graph = next;
		if (selectedKey && !next.nodes.some((node) => node.key === selectedKey)) {
			selectedKey = null;
			if (panel === 'node') {
				panel = null;
				draft = null;
			}
		}
		if (initial) {
			const params = page.url.searchParams;
			const requestedView = params.get('view');
			if (requestedView === 'list' || requestedView === 'graph') view = requestedView;
			const requestedLayout = params.get('layout');
			if (requestedLayout === 'free' || requestedLayout === 'flow') layoutMode = requestedLayout;
			const requestedNode = params.get('node');
			if (requestedNode) {
				if (next.nodes.some((node) => node.key === requestedNode)) {
					openNode(requestedNode, false);
				} else {
					void handleStaleNode(requestedNode);
				}
			}
			fitToken += 1;
		} else if (!dirty && panel === 'node' && mode === 'edit' && selectedKey) {
			const node = next.nodes.find((item) => item.key === selectedKey);
			if (node) {
				draft = draftFrom(node);
				baseline = signature(draft);
			}
		}
	}

	async function externalChange(merge = false): Promise<void> {
		if (!graph) return;
		if (dirty && !merge) {
			changed = true;
			return;
		}
		try {
			const previous = graph;
			const next = await api.graph(slug);
			if (previous !== graph || next.project.slug !== slug) return;
			if (dirty && !merge) {
				changed = true;
				return;
			}
			if (dirty && draft && selectedKey && mode === 'edit') {
				const oldNode = nodeByKey(previous, selectedKey);
				const freshNode = nodeByKey(next, selectedKey);
				if (oldNode && freshNode) {
					const fresh = draftFrom(freshNode);
					const old = draftFrom(oldNode);
					const edits = { ...draft };
					for (const field of ['title', 'body'] as const)
						if (edits[field] === old[field]) edits[field] = fresh[field];
					if (edits.kind === old.kind && edits.status === old.status) {
						edits.kind = fresh.kind;
						edits.status = fresh.status;
					}
					draft = edits;
					baseline = signature(fresh);
				}
			}
			applyGraph(next);
			changed = false;
		} catch {
			// The open graph stays; the next poll or action retries.
		}
	}

	function announce(): void {
		ignore = true;
		window.dispatchEvent(new Event('ant:data-changed'));
		ignore = false;
	}

	function syncUrl(): void {
		if (!slug || page.params.slug !== slug) return;
		const params = new URLSearchParams(window.location.search);
		params.set('view', view);
		if (selectedKey) params.set('node', selectedKey);
		else params.delete('node');
		if (layoutMode !== 'flow') params.set('layout', layoutMode);
		else params.delete('layout');
		const query = params.toString();
		void goto(`${page.url.pathname}${query ? `?${query}` : ''}`, {
			replace: true,
			shallow: true,
			state: {}
		});
	}

	function setView(next: 'graph' | 'list'): void {
		if (linkMode) cancelLink();
		view = next;
		syncUrl();
		if (next === 'graph') fitToken += 1;
	}

	function setLayout(next: 'flow' | 'free'): void {
		layoutMode = next;
		localStorage.setItem(`ant:layout:${slug}`, next);
		fitToken += 1;
		syncUrl();
	}

	function openNode(key: string, push = true): void {
		const node = graph ? nodeByKey(graph, key) : null;
		if (!node) return;
		selectedKey = key;
		lastSelected = key;
		mode = 'edit';
		draft = draftFrom(node);
		baseline = signature(draft);
		panel = 'node';
		nodeError = null;
		openToken += 1;
		if (push) syncUrl();
	}

	function openCreateNow(): void {
		if (!graph) return;
		const anchor = selectedKey ? positions[selectedKey] : null;
		const next = newDraft(graph, graph.nodes);
		if (anchor) {
			next.x = anchor.x + 48;
			next.y = anchor.y + 48;
		}
		selectedKey = null;
		mode = 'create';
		draft = next;
		baseline = signature(next);
		panel = 'node';
		nodeError = null;
		openToken += 1;
		syncUrl();
	}

	function openKindsNow(): void {
		panel = 'kinds';
		selectedKey = null;
		kindsError = null;
		syncUrl();
	}

	function blurFocusedNode(): void {
		const active = document.activeElement;
		if (active instanceof HTMLElement && active.closest('[data-node-key]')) {
			active.blur();
		}
	}

	function closeNow(updateUrl = true): void {
		const key = selectedKey ?? lastSelected;
		panel = null;
		selectedKey = null;
		draft = null;
		nodeError = null;
		if (updateUrl) syncUrl();
		if (view === 'graph') blurFocusedNode();
		else if (key) focusNode(key);
	}

	function deselectFromCanvas(): void {
		if (panel === 'node') {
			requestClose();
		} else if (selectedKey) {
			selectedKey = null;
			syncUrl();
			blurFocusedNode();
		}
	}

	async function leaveEditPanel(nextAction: () => void, fallbackPending: Pending): Promise<void> {
		if (panel === 'node' && mode === 'edit' && dirty && draft?.title.trim()) {
			const ok = await flushNodeSave();
			if (ok || !dirty) {
				nextAction();
				return;
			}
		}
		if (panel === 'node' && dirty) {
			pending = fallbackPending;
			switchOpen = true;
			return;
		}
		nextAction();
	}

	function requestSelect(key: string): void {
		if (linkMode) {
			pickLink(key);
			return;
		}
		if (selectedKey === key && panel === 'node' && mode === 'edit') {
			void flushNodeSave();
			return;
		}
		void leaveEditPanel(
			() => {
				if (panel === 'kinds') panel = null;
				openNode(key);
			},
			{ kind: 'select', key }
		);
	}

	function startLink(): void {
		if (!graph || graph.nodes.length < 2) return;
		linkMode = true;
		linkSource = selectedKey;
	}

	function pickLink(key: string): void {
		if (!linkSource) {
			linkSource = key;

			return;
		}
		if (key === linkSource) {
			showToast('An edge cannot point at itself', { tone: 'problem' });
			return;
		}
		linkTarget = key;
		linkKind = graph?.edgeKinds[0]?.slug ?? '';
		linkNote = '';
		linkMode = false;
		linkOpen = true;
	}

	async function confirmLink(): Promise<void> {
		if (!graph || !linkSource || !linkTarget || linkBusy) return;
		const from = linkSource;
		const to = linkTarget;
		linkBusy = true;
		try {
			const next = await api.addEdge(slug, from, to, linkKind, linkNote);
			graph = next;
			linkOpen = false;
			linkSource = null;
			linkTarget = null;
			announce();
			showToast('Link added', { tone: 'done' });
		} catch (cause) {
			showToast(errorText(cause), { tone: 'problem' });
		} finally {
			linkBusy = false;
		}
	}

	function cancelLink(): void {
		linkMode = false;
		linkSource = null;
		linkTarget = null;
		linkOpen = false;
	}

	function requestClose(): void {
		if (panel === 'kinds') {
			panel = null;
			if (lastSelected) focusNode(lastSelected);
			return;
		}
		void leaveEditPanel(() => closeNow(), { kind: 'close' });
	}

	function requestNew(): void {
		void leaveEditPanel(() => openCreateNow(), { kind: 'new' });
	}

	function requestKinds(): void {
		void leaveEditPanel(() => openKindsNow(), { kind: 'kinds' });
	}

	function resolvePending(): void {
		const action = pending;
		pending = null;
		confirmSwitch(false);
		if (!action) return;
		if (action.kind === 'navigate') {
			closeNow(false);
			void goto(action.url);
		} else if (action.kind === 'select') openNode(action.key);
		else if (action.kind === 'close') closeNow();
		else if (action.kind === 'new') openCreateNow();
		else if (action.kind === 'kinds') openKindsNow();
	}

	function confirmSwitch(open: boolean): void {
		switchOpen = open;
		if (!open) pending = null;
	}

	function focusNode(key: string): void {
		if (view === 'graph') return;
		void tick().then(() => {
			const safe = CSS.escape(key);
			const target = document.querySelector<HTMLElement>(`[data-row-key="${safe}"]`);
			target?.focus();
		});
	}

	async function saveNode(silent = false): Promise<boolean> {
		if (activeSave) {
			await activeSave;
		}
		const run = performSave(silent);
		activeSave = run;
		try {
			return await run;
		} finally {
			if (activeSave === run) activeSave = null;
		}
	}

	async function flushNodeSave(): Promise<boolean> {
		if (activeSave) {
			const ok = await activeSave;
			if (!ok && dirty) return false;
		}
		if (panel === 'node' && mode === 'edit' && dirty) {
			return saveNode(true);
		}
		return true;
	}

	async function performSave(silent: boolean): Promise<boolean> {
		if (!graph || !draft || (mode === 'edit' && !dirty)) return true;
		if (!draft.title.trim()) {
			if (!silent) nodeError = 'A title is required';
			return false;
		}
		nodeBusy = true;
		nodeError = null;
		const savingKey = draft.key;
		const wasCreate = mode === 'create';
		const title = draft.title.trim();
		const body = draft.body;
		const kind = draft.kind;
		const status = draft.status;
		const snapSig = JSON.stringify([kind, status, title, body]);
		const current = wasCreate ? null : graph.nodes.find((node) => node.key === savingKey);
		try {
			const next = await api.setNode(
				slug,
				savingKey,
				kind,
				title,
				body,
				status,
				current?.x ?? draft.x,
				current?.y ?? draft.y
			);
			const saved = next.nodes.find((node) => node.key === savingKey);
			graph = next;
			if (wasCreate || selectedKey === savingKey) {
				selectedKey = savingKey;
				lastSelected = savingKey;
				mode = 'edit';
			}
			if (draft && draft.key === savingKey) {
				baseline = saved ? signature(draftFrom(saved)) : snapSig;
				if (
					saved &&
					toneOf(next, saved) === 'done' &&
					(!current || toneOf(next, current) !== 'done')
				) {
					stampToken += 1;
				}
				const currentTrimmedSig = JSON.stringify([
					draft.kind,
					draft.status,
					draft.title.trim(),
					draft.body
				]);
				if (saved && (wasCreate || (!silent && currentTrimmedSig === snapSig))) {
					draft = draftFrom(saved);
				}
			}
			if (wasCreate) panel = 'node';
			announce();
			if (wasCreate) fitToken += 1;
			if (!silent) {
				showToast(wasCreate ? 'Node added' : 'Node saved', { tone: 'done' });
			}
			if (wasCreate) syncUrl();
			return true;
		} catch (cause) {
			nodeError = errorText(cause);
			return false;
		} finally {
			nodeBusy = false;
		}
	}

	async function deleteNode(): Promise<void> {
		if (!graph || !draft || nodeBusy) return;
		const key = draft.key;
		const title = draft.title;
		nodeBusy = true;
		nodeError = null;
		try {
			const next = await api.deleteNode(slug, key);
			graph = next;
			selectedKey = null;
			panel = null;
			draft = null;
			announce();
			showToast(`Deleted "${title}"`, { tone: 'done' });
			syncUrl();
			if (lastSelected) focusNode(lastSelected);
		} catch (cause) {
			nodeError = errorText(cause);
		} finally {
			nodeBusy = false;
		}
	}

	async function linkNode(target: string, kind: string, note: string): Promise<boolean> {
		if (!graph || !draft || nodeBusy) return false;
		nodeBusy = true;
		nodeError = null;
		try {
			const next = await api.addEdge(slug, draft.key, target, kind, note);
			graph = next;
			announce();
			showToast('Link added', { tone: 'done' });
			return true;
		} catch (cause) {
			nodeError = errorText(cause);
			return false;
		} finally {
			nodeBusy = false;
		}
	}

	async function unlinkNode(edge: EdgeDto): Promise<void> {
		if (!graph || nodeBusy) return;
		nodeBusy = true;
		nodeError = null;
		try {
			const next = await api.removeEdge(slug, edge.fromKey, edge.toKey, edge.kindSlug);
			graph = next;
			announce();
			showToast('Link removed', { tone: 'done' });
		} catch (cause) {
			nodeError = errorText(cause);
		} finally {
			nodeBusy = false;
		}
	}

	async function moveNode(key: string, x: number, y: number): Promise<void> {
		if (!graph) return;
		const manual = layoutMode === 'free';
		const moved = { ...positions, [key]: { x, y } };
		try {
			const next = manual
				? await api.moveNode(slug, key, x, y)
				: await api.moveNodes(
						slug,
						Object.entries(moved).map(([key, point]) => ({ key, ...point }))
					);
			if (next.project.slug !== slug) return;
			graph = next;
			if (!manual) {
				layoutMode = 'free';
				localStorage.setItem(`ant:layout:${slug}`, 'free');
				syncUrl();
			}
		} catch (cause) {
			showToast(errorText(cause), { tone: 'problem' });
			void loadGraph(false);
		}
	}

	async function moveGroup(moves: Array<{ key: string; x: number; y: number }>): Promise<void> {
		if (!graph || moves.length === 0) return;
		const manual = layoutMode === 'free';
		const moved = { ...positions };
		for (const item of moves) moved[item.key] = { x: item.x, y: item.y };
		try {
			const payload = manual
				? moves
				: Object.entries(moved).map(([key, point]) => ({ key, ...point }));
			const next = await api.moveNodes(slug, payload);
			if (next.project.slug !== slug) return;
			graph = next;
			if (!manual) {
				layoutMode = 'free';
				localStorage.setItem(`ant:layout:${slug}`, 'free');
				syncUrl();
			}
		} catch (cause) {
			showToast(errorText(cause), { tone: 'problem' });
			void loadGraph(false);
		}
	}

	async function tidy(): Promise<void> {
		if (!graph || tidying) return;
		tidying = true;
		try {
			const computed = layoutGraph(
				{
					nodes: graph.nodes,
					edges: graph.edges,
					kinds: graph.kinds,
					edgeKinds: graph.edgeKinds,
					free: layoutMode === 'free',
					useManual: false
				},
				focusKey
			);
			const positions = graph.nodes.flatMap((node) => {
				const point = computed.positions[node.key];
				return point ? [{ key: node.key, x: point.x, y: point.y }] : [];
			});
			const next = await api.moveNodes(slug, positions);
			graph = next;
			fitToken += 1;
			showToast('Tidied', { tone: 'done' });
			announce();
		} catch (cause) {
			showToast(errorText(cause), { tone: 'problem' });
		} finally {
			tidying = false;
		}
	}

	async function saveKind(value: KindDraft, isNew: boolean): Promise<boolean> {
		if (!graph) return false;
		kindsBusy = true;
		kindsError = null;
		try {
			const statuses: StatusDto[] = value.statuses.map((status) => ({ ...status }));
			const next = isNew
				? await api.createKind(
						slug,
						value.slug,
						value.label.trim(),
						value.icon,
						statuses,
						value.defaultStatus,
						value.position
					)
				: await api.updateKind(
						slug,
						value.original ?? value.slug,
						value.label.trim(),
						value.icon,
						statuses,
						value.defaultStatus,
						value.position
					);
			graph = next;
			announce();
			showToast(isNew ? 'Kind added' : 'Kind saved', { tone: 'done' });
			return true;
		} catch (cause) {
			kindsError = errorText(cause);
			return false;
		} finally {
			kindsBusy = false;
		}
	}

	async function deleteKind(kind: string): Promise<boolean> {
		if (!graph) return false;
		kindsBusy = true;
		kindsError = null;
		try {
			const next = await api.deleteKind(slug, kind);
			graph = next;
			announce();
			showToast('Kind deleted', { tone: 'done' });
			return true;
		} catch (cause) {
			kindsError = errorText(cause);
			return false;
		} finally {
			kindsBusy = false;
		}
	}

	async function saveEdgeKind(value: EdgeKindDraft, isNew: boolean): Promise<boolean> {
		if (!graph) return false;
		kindsBusy = true;
		kindsError = null;
		try {
			const next = isNew
				? await api.createEdgeKind(
						slug,
						value.slug,
						value.label.trim(),
						value.inverseLabel.trim(),
						value.style,
						value.position
					)
				: await api.updateEdgeKind(
						slug,
						value.original ?? value.slug,
						value.label.trim(),
						value.inverseLabel.trim(),
						value.style,
						value.position
					);
			graph = next;
			announce();
			showToast(isNew ? 'Edge kind added' : 'Edge kind saved', { tone: 'done' });
			return true;
		} catch (cause) {
			kindsError = errorText(cause);
			return false;
		} finally {
			kindsBusy = false;
		}
	}

	async function deleteEdgeKind(kind: string): Promise<boolean> {
		if (!graph) return false;
		kindsBusy = true;
		kindsError = null;
		try {
			const next = await api.deleteEdgeKind(slug, kind);
			graph = next;
			announce();
			showToast('Edge kind deleted', { tone: 'done' });
			return true;
		} catch (cause) {
			kindsError = errorText(cause);
			return false;
		} finally {
			kindsBusy = false;
		}
	}

	function filterKind(kind: string, status?: string): void {
		filter = {
			...emptyFilter(),
			kinds: new Set([kind]),
			statuses: new Set(status ? [`${kind}/${status}`] : [])
		};
		panel = null;
		if (lastSelected) focusNode(lastSelected);
	}

	function sortBy(key: SortKey): void {
		if (sortKey === key) sortDir = sortDir === 'asc' ? 'desc' : 'asc';
		else {
			sortKey = key;
			sortDir = 'asc';
		}
	}

	function sortLabel(key: SortKey): string {
		if (sortKey !== key) return '';
		return sortDir === 'asc' ? ' ↑' : ' ↓';
	}

	function focusSearch(): void {
		document.querySelector<HTMLInputElement>('input[type="search"]')?.focus();
	}

	function onKeydown(event: KeyboardEvent): void {
		if (event.defaultPrevented) return;
		const dialog = document.querySelector(
			'dialog[open], [aria-modal="true"], [role="alertdialog"]'
		);
		const mod = event.metaKey || event.ctrlKey;
		if (dialog) return;
		const editable = isEditableTarget(event.target);

		if (event.key === 'Escape') {
			const openMenu = document.querySelector<HTMLDetailsElement>('.toolbar details[open]');
			if (openMenu) {
				event.preventDefault();
				openMenu.open = false;
				openMenu.querySelector('summary')?.focus();
				return;
			}
		}
		if (mod && event.key === '/') {
			event.preventDefault();
			shortcutsOpen = true;
			return;
		}
		if (mod && event.key === '1') {
			event.preventDefault();
			event.stopPropagation();
			setView('graph');
			return;
		}
		if (mod && event.key === '2') {
			event.preventDefault();
			event.stopPropagation();
			setView('list');
			return;
		}
		if (event.key === 'Escape' && linkMode) {
			event.preventDefault();
			event.stopPropagation();
			cancelLink();
			return;
		}
		if (mod && event.key === '0') {
			if (view !== 'graph') return;
			event.preventDefault();
			event.stopPropagation();
			fitToken += 1;
			return;
		}
		if (mod && event.key.toLowerCase() === 'f') {
			event.preventDefault();
			event.stopPropagation();
			focusSearch();
			return;
		}
		if (mod && event.key.toLowerCase() === 's') {
			event.preventDefault();
			event.stopPropagation();
			if (panel === 'node') void saveNode();
			return;
		}
		if (mod && event.key === 'Enter') {
			event.preventDefault();
			event.stopPropagation();
			if (panel === 'node') void saveNode();
			return;
		}
		if (editable || mod || event.altKey) return;
		if (event.key === '?') {
			event.preventDefault();
			event.stopPropagation();
			shortcutsOpen = true;
			return;
		}
		if (event.key === '/' && !event.shiftKey) {
			event.preventDefault();
			event.stopPropagation();
			focusSearch();
			return;
		}
		if (event.key === 'Escape') {
			event.preventDefault();
			event.stopPropagation();
			if (panel === 'kinds') closeNow();
			else if (panel === 'node') requestClose();
			else if (selectedKey) {
				selectedKey = null;
				syncUrl();
				if (view === 'graph') blurFocusedNode();
			}
			return;
		}
		if (event.key.toLowerCase() === 'n') {
			event.preventDefault();
			event.stopPropagation();
			requestNew();
			return;
		}
		if (event.key.toLowerCase() === 'l') {
			event.preventDefault();
			event.stopPropagation();
			startLink();
			return;
		}
		if (event.key.toLowerCase() === 'e') {
			event.preventDefault();
			event.stopPropagation();
			requestKinds();
		}
	}

	const shortcutGroups = $derived.by(() => {
		const plat = detectPlatform();
		const key = (spec: string): string => formatShortcut(spec, plat);
		return [
			{
				scope: 'Global',
				rows: [
					{ keys: key('mod+k'), label: 'Command palette' },
					{ keys: key('mod+/'), label: 'Keyboard' }
				]
			},
			{
				scope: 'Graph',
				rows: [
					{ keys: 'N', label: 'New node' },
					{ keys: 'L', label: 'Link nodes' },
					{ keys: 'E', label: 'Kinds' },
					{ keys: `${key('mod+f')} / /`, label: 'Search' },
					{ keys: `${key('mod+1')} / ${key('mod+2')}`, label: 'Graph / List' },
					...(view === 'graph' ? [{ keys: key('mod+0'), label: 'Fit' }] : []),
					{ keys: `${key('mod+s')} / ${key('mod+enter')}`, label: 'Save the panel' },
					{ keys: 'Esc', label: 'Close the panel' },
					{ keys: '?', label: 'Shortcuts' }
				]
			}
		];
	});
</script>

<div class="workspace">
	<header class="head" data-tauri-drag-region>
		<div class="identity" data-tauri-drag-region>
			<h1 data-tauri-drag-region>{project?.name ?? slug}</h1>
			{#if project?.path}<span class="path" title={project.path} data-tauri-drag-region>
					{project.path}
				</span>{/if}
		</div>
		{#if graph}
			<Segmented
				value={view}
				label="View"
				options={[
					{ value: 'graph', label: 'Graph' },
					{ value: 'list', label: 'List' }
				]}
				onchange={setView}
			/>
			<div class="actions">
				<Button
					onclick={() => {
						recentOpen = true;
						void loadProjectHistory(slug);
					}}
				>
					Recent
				</Button>
				<Button onclick={requestKinds} shortcut="e">Kinds</Button>
				{#if graph.nodes.length > 1}<Button
						onclick={() => (linkMode ? cancelLink() : startLink())}
						shortcut="l"
					>
						{linkMode ? 'Cancel link' : 'Link'}
					</Button>{/if}
				{#if graph.nodes.length > 0}<Button variant="primary" onclick={requestNew} shortcut="n">
						New node
					</Button>{/if}
			</div>
		{/if}
	</header>
	<div class="main">
		{#if graph && graph.nodes.length > 0}
			<div class="toolbar">
				<ProjectFilters
					bind:filter
					{graph}
					shown={visibleCount}
					total={graph.nodes.length}
					onclear={() => (filter = emptyFilter())}
				/>
			</div>
		{/if}
		{#if linkMode}
			<div class="changed" role="status">
				<span>{linkSource ? 'Choose the node to link to' : 'Choose the starting node'}</span><Button
					onclick={cancelLink}
				>
					Cancel
				</Button>
			</div>
		{/if}
		{#if changed}
			<div class="changed" role="status">
				<span>Graph changed</span>
				<Button
					onclick={() => {
						void externalChange(true);
					}}
				>
					Reload
				</Button>
				<Button onclick={() => (changed = false)}>Keep editing</Button>
			</div>
		{/if}

		<div class="body">
			{#if loading}
				<Skeleton lines={6} />
			{:else if loadError}
				<EmptyState title={loadError}>
					{#snippet action()}
						<Button onclick={() => void goto('/')}>All projects</Button>
					{/snippet}
				</EmptyState>
			{:else if graph && graph.nodes.length === 0}
				<EmptyState title="No nodes">
					{#snippet action()}
						<Button variant="primary" onclick={requestNew}>Add node</Button>
					{/snippet}
				</EmptyState>
			{:else if graph && visibleCount === 0}
				<EmptyState title="No nodes match">
					{#snippet action()}
						<Button onclick={() => (filter = emptyFilter())}>Clear filters</Button>
					{/snippet}
				</EmptyState>
			{:else if graph && view === 'graph'}
				<GraphCanvas
					{graph}
					{positions}
					sizes={cascade?.sizes ?? {}}
					{selectedKey}
					{pathKeys}
					{visible}
					unlinked={cascade?.unlinked ?? []}
					unlinkedY={cascade?.unlinkedY ?? 0}
					freeLayout={layoutMode === 'free'}
					{fitToken}
					{linkMode}
					{linkSource}
					onselect={requestSelect}
					ondeselect={deselectFromCanvas}
					onopen={requestSelect}
					onmove={(key, x, y) => void moveNode(key, x, y)}
					onmovegroup={(moves) => void moveGroup(moves)}
				>
					{#snippet layoutControls()}
						<Select
							name="Graph layout"
							value={layoutMode}
							options={[
								{ value: 'flow', label: 'Flow layout' },
								{ value: 'free', label: 'Free layout' }
							]}
							onchange={(value) => setLayout(value === 'free' ? 'free' : 'flow')}
						/>
						<Button
							onclick={() => {
								if (graph?.nodes.some((node) => node.x != null && node.y != null)) tidyOpen = true;
								else void tidy();
							}}
							busy={tidying}
						>
							Tidy
						</Button>
					{/snippet}
				</GraphCanvas>
			{:else if graph}
				<div class="list">
					<table>
						<thead>
							<tr>
								<th
									scope="col"
									aria-sort={sortKey === 'title'
										? sortDir === 'asc'
											? 'ascending'
											: 'descending'
										: 'none'}
								>
									<button type="button" onclick={() => sortBy('title')}>
										Title{sortLabel('title')}
									</button>
								</th>
								<th
									scope="col"
									aria-sort={sortKey === 'kind'
										? sortDir === 'asc'
											? 'ascending'
											: 'descending'
										: 'none'}
								>
									<button type="button" onclick={() => sortBy('kind')}>
										Kind{sortLabel('kind')}
									</button>
								</th>
								<th
									scope="col"
									aria-sort={sortKey === 'status'
										? sortDir === 'asc'
											? 'ascending'
											: 'descending'
										: 'none'}
								>
									<button type="button" onclick={() => sortBy('status')}>
										Status{sortLabel('status')}
									</button>
								</th>
								<th
									scope="col"
									class="num"
									aria-sort={sortKey === 'edges'
										? sortDir === 'asc'
											? 'ascending'
											: 'descending'
										: 'none'}
								>
									<button type="button" onclick={() => sortBy('edges')}>
										Edges{sortLabel('edges')}
									</button>
								</th>
							</tr>
						</thead>
						<tbody>
							{#each rows as node (node.key)}
								<tr
									tabindex="0"
									data-row-key={node.key}
									class:selected={selectedKey === node.key}
									aria-current={selectedKey === node.key ? 'true' : undefined}
									onclick={() => requestSelect(node.key)}
									onkeydown={(event) => {
										if (event.key === 'Enter' || event.key === ' ') {
											event.preventDefault();
											requestSelect(node.key);
										}
									}}
								>
									<td>
										<span class="row-title">
											<strong>{node.title}</strong>
											<span class="key">{node.key}</span>
										</span>
									</td>
									<td>
										<span class="kind-cell">
											<KindIcon
												name={graph.kinds.find((kind) => kind.slug === node.kindSlug)?.icon ?? ''}
											/>
											{kindLabel(graph, node.kindSlug)}
										</span>
									</td>
									<td>
										<span class="status-cell">
											<Dot tone={stateDotTone(stateToneOf(graph, node))} />
											{statusLabel(graph, node)}
										</span>
									</td>
									<td class="num">{edgeCount(graph, node.key)}</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
			{/if}
		</div>
	</div>

	{#if panel === 'node' && graph && draft}
		<div class="panel-wrap">
			<NodePanel
				{graph}
				bind:draft
				{dirty}
				prerequisites={cascade?.direct ?? []}
				ancestors={cascade?.path ?? []}
				history={nodeHistory}
				{mode}
				busy={nodeBusy}
				error={nodeError}
				{openToken}
				{stampToken}
				onclose={requestClose}
				onsave={() => void saveNode(false)}
				onautosave={() => saveNode(true)}
				ondelete={() => void deleteNode()}
				onlink={linkNode}
				onunlink={(edge) => void unlinkNode(edge)}
				onselect={requestSelect}
			/>
		</div>
	{:else if panel === 'kinds' && graph}
		<div class="panel-wrap">
			<KindsPanel
				{graph}
				busy={kindsBusy}
				error={kindsError}
				onclose={() => {
					panel = null;
					if (lastSelected) focusNode(lastSelected);
				}}
				onSaveKind={saveKind}
				onDeleteKind={deleteKind}
				onSaveEdgeKind={saveEdgeKind}
				onDeleteEdgeKind={deleteEdgeKind}
				onFilter={filterKind}
				onClearError={() => (kindsError = null)}
			/>
		</div>
	{/if}
</div>

<Confirm
	bind:open={tidyOpen}
	message="Replace saved node positions with the dependency layout?"
	confirmLabel="Tidy graph"
	onconfirm={() => void tidy()}
/>
<Confirm
	bind:open={switchOpen}
	message="Discard the unsaved changes?"
	confirmLabel="Discard"
	onconfirm={resolvePending}
	oncancel={() => (pending = null)}
/>

<Sheet bind:open={linkOpen} title="Link nodes" onclose={cancelLink}>
	<div class="link-sheet">
		<p>{linkFromTitle} → {linkToTitle}</p>
		<Select
			label="Edge kind"
			value={linkKind}
			options={(graph?.edgeKinds ?? []).map((kind) => ({ value: kind.slug, label: kind.label }))}
			onchange={(value) => (linkKind = value)}
		/>
		<Field label="Note" id="page-link-note">
			<input id="page-link-note" bind:value={linkNote} placeholder="Optional" />
		</Field>
		<div class="link-buttons">
			<Button onclick={cancelLink}>Cancel</Button>
			<Button variant="primary" busy={linkBusy} onclick={() => void confirmLink()}>Add link</Button>
		</div>
	</div>
</Sheet>

<Sheet bind:open={recentOpen} title="Recent changes" onclose={() => (recentOpen = false)}>
	{#if projectHistory.length === 0}
		<p class="muted">No events recorded yet.</p>
	{:else}
		<ul class="project-history">
			{#each projectHistory as event (event.id)}
				<li class="project-history-row">
					<span class="project-history-summary">{event.summary}</span>
					<span class="project-history-meta" title={auditTooltip(event.at)}>
						{event.actor} · {event.action} · {auditStamp(event.at)}
					</span>
				</li>
			{/each}
		</ul>
	{/if}
</Sheet>

<ShortcutsDialog bind:open={shortcutsOpen} groups={shortcutsOpen ? shortcutGroups : []} />

<style>
	.workspace {
		position: relative;
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		grid-template-rows: auto minmax(0, 1fr);
		height: 100%;
	}
	.main {
		display: flex;
		flex-direction: column;
		min-height: 0;
		min-width: 0;
	}
	.head {
		grid-column: 1 / -1;
		display: flex;
		align-items: center;
		gap: var(--space-5);
		min-height: var(--space-16);
		padding: var(--space-3) var(--space-6);
		background: var(--color-surface);
		border-bottom: var(--line) solid var(--color-rule);
	}
	.head .actions {
		border-left: var(--line) solid var(--color-rule);
		padding-left: var(--space-4);
	}

	.identity {
		display: flex;
		flex-direction: column;
		gap: var(--space-1);
		min-width: 0;
		margin-right: auto;
	}

	h1 {
		margin: 0;
		overflow: hidden;
		font-size: var(--text-lg);
		font-weight: var(--weight-strong);
		line-height: var(--leading-tight);
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.path {
		overflow: hidden;
		color: var(--color-fg-muted);
		font-size: var(--text-xs);
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.actions {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		flex: none;
	}

	.toolbar {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		padding: var(--space-2) var(--space-6);
		border-bottom: var(--line) solid var(--color-rule);
	}

	.changed {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		padding: var(--space-2) var(--space-6);
		border-bottom: var(--line) solid var(--color-rule);
		background: var(--color-surface);
		font-size: var(--text-sm);
	}

	.changed span {
		margin-right: auto;
		font-weight: var(--weight-strong);
	}

	.body {
		flex: 1;
		min-height: 0;
		display: flex;
		flex-direction: column;
		min-width: 0;
	}

	.panel-wrap {
		width: var(--panel-width);
		height: 100%;
		min-height: 0;
		overflow: hidden;
	}

	.list {
		height: 100%;
		overflow: auto;
	}

	table {
		width: 100%;
		border-collapse: collapse;
		font-size: var(--text-sm);
	}

	th,
	td {
		padding: var(--space-2) var(--space-3);
		border-bottom: var(--line) solid var(--color-rule);
		text-align: left;
		vertical-align: middle;
	}

	th:first-child,
	td:first-child {
		padding-left: var(--space-6);
	}

	th:last-child,
	td:last-child {
		padding-right: var(--space-6);
	}

	thead th {
		position: sticky;
		top: 0;
		z-index: 1;
		background: var(--color-bg-inset);
	}

	th button {
		padding: 0;
		border: none;
		border-radius: var(--radius-s);
		background: none;
		color: var(--color-fg-muted);
		font: inherit;
		font-weight: var(--weight-strong);
		cursor: default;
	}

	th button:hover {
		color: var(--color-fg);
	}

	tbody tr {
		cursor: default;
	}

	tbody tr:hover {
		background: var(--color-hover);
	}

	tbody tr.selected {
		background: var(--color-selection);
	}

	tbody tr:focus-visible {
		outline: var(--focus-width) solid var(--color-accent);
		outline-offset: calc(-1 * var(--focus-width));
	}

	.row-title {
		display: flex;
		flex-direction: column;
		gap: var(--space-1);
	}

	.row-title strong {
		font-weight: var(--weight-strong);
		overflow-wrap: anywhere;
	}

	.project-history {
		display: flex;
		flex-direction: column;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.project-history-row {
		display: flex;
		flex-direction: column;
		gap: var(--space-1);
		padding: var(--space-2) 0;
		border-bottom: var(--line) solid var(--color-rule);
		font-size: var(--text-sm);
	}

	.project-history-row:last-child {
		border-bottom: none;
	}

	.project-history-summary {
		overflow-wrap: anywhere;
	}

	.project-history-meta {
		color: var(--color-fg-muted);
		font-size: var(--text-xs);
	}

	.muted {
		margin: 0;
		color: var(--color-fg-muted);
		font-size: var(--text-sm);
	}

	.key {
		color: var(--color-fg-muted);
		font-size: var(--text-xs);
	}

	.kind-cell,
	.status-cell {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
	}

	.num {
		text-align: right;
		font-variant-numeric: tabular-nums;
	}

	.link-sheet {
		display: flex;
		flex-direction: column;
		gap: var(--space-4);
		padding: var(--space-4);
	}

	.link-sheet p {
		margin: 0;
		font-size: var(--text-sm);
	}

	.link-buttons {
		display: flex;
		justify-content: flex-end;
		gap: var(--space-2);
	}

	@media (max-width: 1100px) {
		.panel-wrap {
			position: absolute;
			grid-row: 2;
			grid-column: 1 / -1;
			inset: 0 0 0 auto;
			z-index: 5;
		}
	}
</style>
