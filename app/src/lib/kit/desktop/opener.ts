// kit:desktop@1.1.0 — library file, do not edit. Update with: kit update desktop
/**
 * Open a link outside the app: in Tauri through the opener plugin, which the app must have
 * installed and allowed, in a browser in a new tab.
 */
export async function openExternal(url: string): Promise<void> {
	if (typeof window === 'undefined') return;
	const { invoke, isTauri } = await import('@tauri-apps/api/core');
	if (isTauri()) {
		await invoke('plugin:opener|open_url', { url });
		return;
	}
	window.open(url, '_blank', 'noopener,noreferrer');
}
