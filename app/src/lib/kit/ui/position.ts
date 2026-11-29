// kit:ui@1.2.0 — library file, do not edit. Update with: kit update ui
export type Placement = 'bottom-start' | 'bottom-end' | 'top-start' | 'top-end';

export type Point = { left: number; top: number; placement: Placement };

/**
 * Place a floating element near an anchor, then flip it when it would leave the viewport.
 * The browser's own anchor positioning is not available in every webview kit targets, so
 * this measures instead. Call it after the floating element is in the DOM.
 */
export function place(
	anchor: Element,
	floating: Element,
	options: { placement?: Placement; gap?: number; padding?: number } = {}
): Point {
	const gap = options.gap ?? 8;
	const padding = options.padding ?? 8;
	const a = anchor.getBoundingClientRect();
	const f = floating.getBoundingClientRect();
	const preferred = options.placement ?? 'bottom-start';
	const below = preferred.startsWith('bottom');
	const leftAligned = preferred.endsWith('start');
	const width = typeof window === 'undefined' ? 1024 : window.innerWidth;
	const height = typeof window === 'undefined' ? 768 : window.innerHeight;
	let top = below ? a.bottom + gap : a.top - f.height - gap;
	let left = leftAligned ? a.left : a.right - f.width;
	let placement = preferred;
	if (below && top + f.height > height - padding) {
		top = a.top - f.height - gap;
		placement = preferred.replace('bottom', 'top') as Placement;
	} else if (!below && top < padding) {
		top = a.bottom + gap;
		placement = preferred.replace('top', 'bottom') as Placement;
	}
	if (left + f.width > width - padding) left = width - f.width - padding;
	if (left < padding) left = padding;
	if (top < padding) top = padding;
	return { left, top, placement };
}

/** Move a point so a box of this size, with its top left there, stays inside the window. */
export function keepInside(
	point: { left: number; top: number },
	size: { width: number; height: number },
	padding = 8
): { left: number; top: number } {
	return {
		left: Math.max(padding, Math.min(point.left, window.innerWidth - size.width - padding)),
		top: Math.max(padding, Math.min(point.top, window.innerHeight - size.height - padding))
	};
}
