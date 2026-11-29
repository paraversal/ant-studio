// kit:desktop@1.1.0 — library file, do not edit. Update with: kit update desktop
export type Appearance = 'system' | 'light' | 'dark';

/** Apply an appearance to the page, and to the native window in Tauri. */
export async function applyAppearance(appearance: Appearance): Promise<void> {
	if (typeof document !== 'undefined') {
		document.documentElement.dataset.appearance = appearance;
	}
	try {
		const { isTauri } = await import('@tauri-apps/api/core');
		if (!isTauri()) return;
		const { getCurrentWindow } = await import('@tauri-apps/api/window');
		await getCurrentWindow().setTheme(appearance === 'system' ? null : appearance);
	} catch {
		// A browser has no native window; the page attribute is the whole job.
	}
}
