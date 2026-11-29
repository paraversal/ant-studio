// kit:format@1.1.0 — library file, do not edit. Update with: kit update format
const MINUS = '−';

export type SignStyle = 'plain' | 'always' | 'magnitude';

export type MoneyOptions = {
	currency: string;
	locale: string;
	/** `plain` writes a minus for a negative; `always` adds a plus for a positive; `magnitude` drops the sign. */
	sign?: SignStyle;
	/** Digits after the decimal mark; the currency's own (2 for EUR, 0 for JPY) by default. */
	digits?: number;
};

/** How many digits a currency's minor unit has: 2 for EUR, 0 for JPY, 3 for KWD. */
export function currencyDigits(currency: string): number {
	return (
		new Intl.NumberFormat('en', {
			style: 'currency',
			currency: currency.toUpperCase()
		}).resolvedOptions().maximumFractionDigits ?? 2
	);
}

/**
 * Format integer minor units. This function never takes a float: the app keeps money in
 * integers so a cent cannot be lost to binary floating point.
 */
export function money(minor: number, options: MoneyOptions): string {
	if (!Number.isSafeInteger(minor)) throw new Error(`money: ${minor} is not a safe integer`);
	const digits = options.digits ?? currencyDigits(options.currency);
	const magnitude = Math.abs(minor) / 10 ** digits;
	const text = new Intl.NumberFormat(options.locale, {
		style: 'currency',
		currency: options.currency.toUpperCase(),
		minimumFractionDigits: digits,
		maximumFractionDigits: digits
	}).format(magnitude);
	const fromIntl = text.replace(/^-/, MINUS);
	const style = options.sign ?? 'plain';
	if (style === 'magnitude') return fromIntl;
	if (minor < 0) return fromIntl.startsWith(MINUS) ? fromIntl : `${MINUS}${fromIntl}`;
	if (style === 'always' && minor > 0) return `+${fromIntl}`;
	return fromIntl;
}
