import { isTauri } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { choose } from '$kit/themes/core.ts';
import { applyTheme } from '$kit/themes/apply.svelte.ts';
import { api } from '#lib/ipc/api';
import { settings } from '#lib/state.svelte';
import type { ThemeIndex, ThemeView } from '#lib/ipc/bindings';

export const BUILT_IN = 'built-in';

const emptyIndex: ThemeIndex = {
	themes: [],
	current: { dark: null, light: null },
	defaults: { dark: null, light: null }
};

export const themeState = $state<{ index: ThemeIndex; ready: boolean; error: string | null }>({
	index: emptyIndex,
	ready: false,
	error: null
});

let first = true;
let query: MediaQueryList | undefined;
let stopEvent: (() => void) | undefined;
const onSystemChange = (): void => applyCurrent();

function systemAppearance(): 'dark' | 'light' {
	if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return 'light';
	return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function appearance(): 'dark' | 'light' {
	return settings.appearance === 'system' ? systemAppearance() : settings.appearance;
}

function reduced(): boolean {
	return (
		settings.reducedMotion === 'on' ||
		(settings.reducedMotion === 'system' &&
			typeof window !== 'undefined' &&
			typeof window.matchMedia === 'function' &&
			window.matchMedia('(prefers-reduced-motion: reduce)').matches)
	);
}

export function resolvedTheme(): ThemeView | null {
	if (!themeState.ready || settings.theme === BUILT_IN) return null;
	return choose(themeState.index, settings.theme, appearance());
}

/** Apply the saved choice; the first call at startup does not fade. */
export function applyCurrent(instant = false): void {
	const theme = resolvedTheme();
	applyTheme(theme, { instant: instant || first, reduced: reduced() });
	first = false;
	document.documentElement.dataset.appearance = theme?.variant ?? appearance();
}

export async function loadThemes(instant = false): Promise<void> {
	try {
		themeState.index = await api.themesList();
		themeState.error = null;
	} catch (error) {
		themeState.error = error instanceof Error ? error.message : String(error);
	}
	themeState.ready = true;
	applyCurrent(instant);
}

/** Follow the OS appearance and the Tauri watcher; returns a disposer. */
export function followThemes(): () => void {
	if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
		query = window.matchMedia('(prefers-color-scheme: dark)');
		query.addEventListener('change', onSystemChange);
	}
	if (isTauri()) {
		void listen('themes-changed', () => void loadThemes()).then((stop) => {
			stopEvent = stop;
		});
	} else {
		window.addEventListener('focus', refresh);
	}
	return () => {
		query?.removeEventListener('change', onSystemChange);
		window.removeEventListener('focus', refresh);
		stopEvent?.();
	};
}

function refresh(): void {
	void loadThemes();
}
