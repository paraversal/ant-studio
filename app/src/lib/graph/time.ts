import { day, time } from '$kit/format/dates.ts';

/** Short audit timestamp for tables (`14:22` today, `Yesterday` / `Nov 28` earlier). */
export function auditTime(ms: number | null | undefined, now = new Date()): string {
	if (ms === null || ms === undefined) return '—';
	const label = day(ms, 'en-US', now);
	if (label === '—') return '—';
	if (label === 'Today') return time(ms);
	return label;
}

/** Audit timestamp with time included for read-only event rows. */
export function auditStamp(ms: number, now = new Date()): string {
	const d = day(ms, 'en-US', now);
	if (d === '—') return '—';
	return d === 'Today' ? time(ms) : `${d}, ${time(ms)}`;
}

/** Exact local audit timestamp string for hover tooltips. */
export function auditTooltip(ms: number | null | undefined): string {
	if (ms === null || ms === undefined) return '';
	const date = new Date(ms);
	return Number.isNaN(date.getTime()) ? '' : date.toLocaleString();
}
