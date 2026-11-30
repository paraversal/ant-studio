import { applyAppearance } from '$kit/desktop/window.ts';
import { setMotionSetting } from '$kit/motion/mode.svelte.ts';
import { api } from '#lib/ipc/api';
import { kindLabel } from '#lib/graph/model';
import type { Appearance, GraphDto, ReducedMotion, SettingsDto } from '#lib/ipc/bindings';

export function errorText(error: unknown): string {
	return error instanceof Error ? error.message : String(error);
}

export class SettingsState {
	appearance = $state<Appearance>('system');
	reducedMotion = $state<ReducedMotion>('system');
	theme = $state('system');
	error = $state<string | null>(null);

	async load(): Promise<void> {
		try {
			const settings = await api.settingsGet();
			this.appearance = settings.appearance;
			this.reducedMotion = settings.reducedMotion;
			this.theme = settings.theme;
			await applyAppearance(settings.appearance);
			this.applyMotion();
			this.error = null;
		} catch (error) {
			this.error = errorText(error);
		}
	}

	async setAppearance(appearance: Appearance): Promise<void> {
		this.appearance = appearance;
		await applyAppearance(appearance);
		await this.save();
	}

	async setReducedMotion(reducedMotion: ReducedMotion): Promise<void> {
		this.reducedMotion = reducedMotion;
		this.applyMotion();
		await this.save();
	}

	async setTheme(theme: string): Promise<void> {
		this.theme = theme;
		await this.save();
	}

	private applyMotion(): void {
		setMotionSetting(this.reducedMotion === 'system' ? null : this.reducedMotion === 'on');
	}

	private async save(): Promise<void> {
		try {
			const settings: SettingsDto = {
				appearance: this.appearance,
				reducedMotion: this.reducedMotion,
				theme: this.theme
			};
			await api.settingsSet(settings);
			this.error = null;
		} catch (error) {
			this.error = errorText(error);
		}
	}
}

export const settings = new SettingsState();

export interface PaletteNodeItem {
	key: string;
	title: string;
	kindLabel: string;
	updatedAt: number;
}

/** Shared in-memory snapshot for `⌘K` without extra database queries. */
export const paletteContext = $state<{
	activeProjectSlug: string | null;
	projectSlug: string | null;
	projectName: string | null;
	nodes: PaletteNodeItem[];
}>({
	activeProjectSlug: null,
	projectSlug: null,
	projectName: null,
	nodes: []
});

export function setPaletteProject(graph: GraphDto | null): void {
	if (!graph) {
		paletteContext.projectSlug = null;
		paletteContext.projectName = null;
		paletteContext.nodes = [];
		return;
	}
	paletteContext.activeProjectSlug = graph.project.slug;
	paletteContext.projectSlug = graph.project.slug;
	paletteContext.projectName = graph.project.name;
	paletteContext.nodes = [...graph.nodes]
		.sort((a, b) => b.updatedAt - a.updatedAt || a.title.localeCompare(b.title))
		.map((node) => ({
			key: node.key,
			title: node.title,
			kindLabel: kindLabel(graph, node.kindSlug),
			updatedAt: node.updatedAt
		}));
}
