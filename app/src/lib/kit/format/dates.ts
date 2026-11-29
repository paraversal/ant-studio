// kit:format@1.1.0 — library file, do not edit. Update with: kit update format
type DateInput = Date | string | number;

function date(value: DateInput): Date {
	if (value instanceof Date) return value;
	// A date without a time is a day on the calendar, so it must not shift with the time zone.
	const calendar = typeof value === 'string' && /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
	if (!calendar) return new Date(value);
	return new Date(Number(calendar[1]), Number(calendar[2]) - 1, Number(calendar[3]));
}

function sameDay(a: Date, b: Date): boolean {
	return (
		a.getFullYear() === b.getFullYear() &&
		a.getMonth() === b.getMonth() &&
		a.getDate() === b.getDate()
	);
}

function relativeDay(days: 0 | -1, locale: string): string {
	const text = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(days, 'day');
	return text.charAt(0).toLocaleUpperCase(locale) + text.slice(1);
}

/** Today, Yesterday, the weekday within a week, else the locale's short date. */
export function day(value: DateInput, locale = 'en-US', now = new Date()): string {
	const when = date(value);
	if (Number.isNaN(when.getTime())) return '—';
	if (sameDay(when, now)) return relativeDay(0, locale);
	const yesterday = new Date(now);
	yesterday.setDate(yesterday.getDate() - 1);
	if (sameDay(when, yesterday)) return relativeDay(-1, locale);
	const delta = now.getTime() - when.getTime();
	if (delta >= 0 && delta < 6 * 86_400_000) {
		return new Intl.DateTimeFormat(locale, { weekday: 'short' }).format(when);
	}
	return new Intl.DateTimeFormat(locale, {
		year: when.getFullYear() === now.getFullYear() ? undefined : 'numeric',
		month: 'short',
		day: 'numeric'
	}).format(when);
}

/** A start and end without repeating the month or year. */
export function range(start: DateInput, end: DateInput, locale = 'en-US'): string {
	const a = date(start);
	const b = date(end);
	if (Number.isNaN(a.getTime())) return '—';
	if (Number.isNaN(b.getTime()) || sameDay(a, b)) return day(a, locale);
	return new Intl.DateTimeFormat(locale, {
		year: 'numeric',
		month: 'short',
		day: 'numeric'
	}).formatRange(a, b);
}

export function time(value: DateInput, locale = 'en-US'): string {
	const when = date(value);
	if (Number.isNaN(when.getTime())) return '—';
	return new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' }).format(when);
}
