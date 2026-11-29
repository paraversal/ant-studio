// kit:ui@1.2.0 — library file, do not edit. Update with: kit update ui
const FOCUSABLE =
	'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Keep Tab inside a dialog and return focus to where it was. */
export function trapFocus(
	container: HTMLElement,
	options: { onEscape?: () => void; initial?: HTMLElement | null } = {}
): () => void {
	const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
	const focusables = (): HTMLElement[] =>
		[...container.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
			(element) => !element.hasAttribute('aria-hidden') && element.offsetParent !== null
		);
	const first = options.initial ?? focusables()[0] ?? container;
	first.focus();
	const onKey = (event: KeyboardEvent): void => {
		if (event.key === 'Escape') {
			if (event.defaultPrevented) return;
			event.preventDefault();
			options.onEscape?.();
			return;
		}
		if (event.key !== 'Tab') return;
		const list = focusables();
		if (list.length === 0) {
			event.preventDefault();
			return;
		}
		const firstItem = list[0];
		const lastItem = list[list.length - 1];
		if (!firstItem || !lastItem) return;
		if (event.shiftKey && document.activeElement === firstItem) {
			event.preventDefault();
			lastItem.focus();
		} else if (!event.shiftKey && document.activeElement === lastItem) {
			event.preventDefault();
			firstItem.focus();
		}
	};
	container.addEventListener('keydown', onKey);
	return () => {
		container.removeEventListener('keydown', onKey);
		previous?.focus();
	};
}
