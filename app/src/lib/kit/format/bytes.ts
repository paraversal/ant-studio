// kit:format@1.1.0 — library file, do not edit. Update with: kit update format
const UNITS = ['B', 'KB', 'MB', 'GB', 'TB'] as const;

/** A file size, base 1024, with up to one decimal: `359 MB`, `1.2 GB`, `4 B`. */
export function bytes(value: number, locale = 'en-US'): string {
	if (!Number.isFinite(value) || value < 0) return '—';
	let size = value;
	let unit = 0;
	while (size >= 1024 && unit < UNITS.length - 1) {
		size /= 1024;
		unit += 1;
	}
	const text =
		unit === 0
			? new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(size)
			: new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(size);
	return `${text} ${UNITS[unit]}`;
}

/** Seconds as `1 h 20 min`, `4 min`, `12 s`. */
export function duration(seconds: number): string {
	const total = Math.max(0, Math.round(seconds));
	const hours = Math.floor(total / 3600);
	const minutes = Math.floor((total % 3600) / 60);
	const rest = total % 60;
	if (hours > 0) return `${hours} h${minutes > 0 ? ` ${minutes} min` : ''}`;
	if (minutes > 0) return `${minutes} min${rest > 0 ? ` ${rest} s` : ''}`;
	return `${rest} s`;
}

/** `1 item`, `2 items`; the caller supplies both words. */
export function count(value: number, one: string, many: string): string {
	return `${new Intl.NumberFormat().format(value)} ${value === 1 ? one : many}`;
}

/** A sentence list: `a, b and c`, in the locale's own conjunction. */
export function list(items: readonly string[], locale = 'en-US'): string {
	return new Intl.ListFormat(locale, { type: 'conjunction' }).format(items);
}
