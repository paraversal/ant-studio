import { unwrap } from '$kit/ipc';
import { commands } from './bindings';
import type { NodePositionDto, SettingsDto, StatusDto } from './bindings';

export const api = {
	listProjects: (includeArchived = false) => unwrap(commands.projectsList(includeArchived)),
	projectGet: (slug: string) => unwrap(commands.projectGet(slug)),
	createProject: (slug: string, name: string, path: string | null, description = '') =>
		unwrap(commands.projectsCreate(slug, name, path, description)),
	updateProject: (slug: string, name: string, path: string | null, description: string) =>
		unwrap(commands.projectsUpdate(slug, name, path, description)),
	archiveProject: (slug: string, archived: boolean) =>
		unwrap(commands.projectsArchive(slug, archived)),
	deleteProject: (slug: string, confirmed: boolean) =>
		unwrap(commands.projectsDelete(slug, confirmed)),
	discoverProjects: (dir: string) => unwrap(commands.projectsDiscover(dir)),
	graph: (slug: string) => unwrap(commands.graphGet(slug)),
	nodes: (
		slug: string,
		kind: string | null = null,
		status: string | null = null,
		attention = false
	) => unwrap(commands.nodesList(slug, kind, status, attention)),
	node: (slug: string, key: string) => unwrap(commands.nodeGet(slug, key)),
	kinds: (project: string) => unwrap(commands.kindsList(project)),
	createKind: (
		project: string,
		slug: string,
		label: string,
		icon: string,
		statuses: StatusDto[],
		defaultStatus: string,
		position: number
	) => unwrap(commands.kindCreate(project, slug, label, icon, statuses, defaultStatus, position)),
	updateKind: (
		project: string,
		kind: string,
		label: string,
		icon: string,
		statuses: StatusDto[],
		defaultStatus: string,
		position: number
	) => unwrap(commands.kindUpdate(project, kind, label, icon, statuses, defaultStatus, position)),
	deleteKind: (project: string, kind: string) => unwrap(commands.kindDelete(project, kind)),
	edgeKinds: (project: string) => unwrap(commands.edgeKindsList(project)),
	createEdgeKind: (
		project: string,
		slug: string,
		label: string,
		inverseLabel: string,
		style: string,
		position: number
	) => unwrap(commands.edgeKindCreate(project, slug, label, inverseLabel, style, position)),
	updateEdgeKind: (
		project: string,
		kind: string,
		label: string,
		inverseLabel: string,
		style: string,
		position: number
	) => unwrap(commands.edgeKindUpdate(project, kind, label, inverseLabel, style, position)),
	deleteEdgeKind: (project: string, kind: string) => unwrap(commands.edgeKindDelete(project, kind)),
	setNode: (
		project: string,
		key: string,
		kind: string | null,
		title: string | null,
		body: string | null,
		status: string | null,
		x: number | null = null,
		y: number | null = null
	) => unwrap(commands.nodeSet(project, key, kind, title, body, status, x, y)),
	setNodeStatus: (project: string, key: string, status: string) =>
		unwrap(commands.nodeStatus(project, key, status)),
	moveNode: (project: string, key: string, x: number | null, y: number | null) =>
		unwrap(commands.nodePosition(project, key, x, y)),
	moveNodes: (project: string, positions: NodePositionDto[]) =>
		unwrap(commands.nodePositions(project, positions)),
	deleteNode: (project: string, key: string) => unwrap(commands.nodeDelete(project, key)),
	addEdge: (project: string, from: string, to: string, kind: string, note = '') =>
		unwrap(commands.edgeAdd(project, from, to, kind, note)),
	removeEdge: (project: string, from: string, to: string, kind: string) =>
		unwrap(commands.edgeRemove(project, from, to, kind)),
	attention: (slug: string | null = null) => unwrap(commands.attentionList(slug)),
	events: (slug: string | null = null, limit = 20) => unwrap(commands.eventsRecent(slug, limit)),
	nodeEvents: (slug: string, key: string, limit = 5) =>
		unwrap(commands.nodeEvents(slug, key, limit)),
	dbVersion: () => unwrap(commands.dbVersion()),
	backupsInfo: () => unwrap(commands.backupsInfo()),
	createBackup: () => unwrap(commands.backupCreate()),
	settingsGet: () => unwrap(commands.settingsGet()),
	settingsSet: (settings: SettingsDto) => unwrap(commands.settingsSet(settings)),
	themesList: () => unwrap(commands.themesList()),
	themesApplyAll: (id: string) => unwrap(commands.themesApplyAll(id))
};
