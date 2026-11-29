import { applyAppearance } from '$kit/desktop/window.ts';
import { setMotionSetting } from '$kit/motion/mode.svelte.ts';
import { api } from '#lib/ipc/api';
import type { Appearance, ReducedMotion, SettingsDto } from '#lib/ipc/bindings';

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
