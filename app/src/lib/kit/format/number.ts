// kit:format@1.1.0 — library file, do not edit. Update with: kit update format
export type NumberOptions = Intl.NumberFormatOptions & { locale: string };

export function number(value: number, options: NumberOptions): string {
	const { locale, ...format } = options;
	return new Intl.NumberFormat(locale, format).format(value);
}

/** `0.42` → `42%`. Percent values are fractions, as the web platform uses them. */
export function percent(value: number, options: NumberOptions): string {
	const { locale, ...format } = options;
	return new Intl.NumberFormat(locale, {
		style: 'percent',
		...format
	}).format(value);
}

/** The locale's decimal and grouping separators, from its own formatter. */
export function separators(locale: string): { decimal: string; group: string } {
	const parts = new Intl.NumberFormat(locale).formatToParts(12345.6);
	return {
		decimal: parts.find((part) => part.type === 'decimal')?.value ?? '.',
		group: parts.find((part) => part.type === 'group')?.value ?? ','
	};
}
