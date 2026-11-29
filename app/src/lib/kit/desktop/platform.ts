// kit:desktop@1.1.0 — library file, do not edit. Update with: kit update desktop
import type { Platform } from './shortcuts.ts';

export function platform(): Platform {
	if (typeof navigator === 'undefined') return 'other';
	const nav = navigator as Navigator & { userAgentData?: { platform?: string } };
	return /mac|iphone|ipad|ipod/i.test(nav.userAgentData?.platform ?? nav.platform ?? nav.userAgent)
		? 'mac'
		: 'other';
}

/**
 * Set the operating system on `<html>` as `data-os`, so CSS can size keys without a JavaScript
 * branch. `data-platform` is the app's: `desktop` there turns on the desktop rules in base.css.
 */
export function applyPlatform(): void {
	if (typeof document === 'undefined') return;
	document.documentElement.dataset.os = platform();
}
