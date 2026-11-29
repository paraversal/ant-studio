// kit:ui@1.2.0 — library file, do not edit. Update with: kit update ui
let next = 0;

/** A DOM id that is stable for the life of the calling component. */
export function uid(prefix = 'kit'): string {
	next += 1;
	return `${prefix}-${next}`;
}
