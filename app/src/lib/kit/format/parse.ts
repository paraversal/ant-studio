// kit:format@1.1.0 — library file, do not edit. Update with: kit update format
import { separators } from './number.ts';

export type ParsedAmount = {
	/** Integer minor units, or null when nothing could be read. */
	value: number | null;
	/** The input could be read more than one way; `value` is the best reading. */
	ambiguous: boolean;
	/** One line saying what is wrong, or null. */
	error: string | null;
};

const MINUS = '−';
const NUMBER_ERROR = 'Use digits, one decimal mark and + between amounts.';

/** Currency names that are letters and not an ISO code. */
const NAMES = [
	'kr',
	'zł',
	'kč',
	'ft',
	'lei',
	'fr',
	'rp',
	'rm',
	'a',
	'c',
	'r',
	's',
	'nz',
	'hk',
	'us'
];

function isCurrencyName(word: string): boolean {
	if (NAMES.includes(word)) return true;
	return word.length === 3 && Intl.supportedValuesOf('currency').includes(word.toUpperCase());
}

/** Drop currency signs and names (`€`, `EUR`, `kr`); null when other letters are left. */
function withoutCurrency(text: string): string | null {
	let readable = true;
	const rest = text
		.replace(/\p{Sc}/gu, ' ')
		.replace(
			/(\d?)(\p{L}+)\.?(?=(\s*\d)?)/gu,
			(_, before: string, word: string, after?: string) => {
				// Between two digits a word is part of the number (`1e5`), not a currency.
				if ((before && after) || !isCurrencyName(word.toLowerCase())) readable = false;
				return `${before} `;
			}
		);
	return readable ? rest.trim() : null;
}

/** Take out the spaces around signs and between groups of three; null when others are left. */
function withoutSpaces(text: string): string | null {
	const joined = text.replace(/\s*([+\-−])\s*/g, '$1').replace(/(\d)\s(?=\d{3}(?!\d))/g, '$1');
	return /\s/.test(joined) ? null : joined;
}

/**
 * Read a typed amount, including a sum such as `1,29+1,49`. The result is integer minor
 * units, the same shape `money()` takes. A value with one separator and three digits after
 * it (`1.234`) is flagged: in some locales it is a thousand and in others a fraction.
 */
export function parseAmount(
	text: string,
	locale: string,
	options: { digits?: number } = {}
): ParsedAmount {
	const digits = options.digits ?? 2;
	const input = text.trim();
	if (!input) return { value: null, ambiguous: false, error: null };
	const plain = withoutCurrency(input);
	const cleaned = plain === null ? null : withoutSpaces(plain);
	if (cleaned === '') return { value: null, ambiguous: false, error: 'No amount found.' };
	if (cleaned === null || !/^[+\-−\d.,’']+$/.test(cleaned)) {
		return { value: null, ambiguous: false, error: NUMBER_ERROR };
	}
	if (/[+\-−]$/.test(cleaned) || /[+\-−]{2}/.test(cleaned)) {
		return { value: null, ambiguous: false, error: 'An amount is missing between the signs.' };
	}
	const chunks = cleaned.match(/[+\-−]?[^+\-−]+/g) ?? [];
	if (chunks.length === 0) {
		return { value: null, ambiguous: false, error: 'No amount found.' };
	}
	let total = 0;
	let ambiguous = false;
	for (const chunk of chunks) {
		const negative = chunk.startsWith('-') || chunk.startsWith(MINUS);
		const term = negative ? chunk.slice(1) : chunk.startsWith('+') ? chunk.slice(1) : chunk;
		if (!term) {
			return { value: null, ambiguous: false, error: 'An amount is missing between the signs.' };
		}
		const parsed = parseTerm(term, locale, digits);
		if (parsed.error || parsed.value === null) {
			return { value: null, ambiguous: false, error: parsed.error ?? 'No amount found.' };
		}
		ambiguous ||= parsed.ambiguous;
		total += (negative ? -1 : 1) * parsed.value;
	}
	if (!Number.isSafeInteger(total)) {
		return { value: null, ambiguous: false, error: 'That amount is too large.' };
	}
	return { value: total === 0 ? 0 : total, ambiguous, error: null };
}

function parseTerm(raw: string, locale: string, digits: number): ParsedAmount {
	const { decimal, group } = separators(locale);
	const term = raw.replace(/['’]/g, group);
	if (!term || !/\d/.test(term)) {
		return { value: null, ambiguous: false, error: 'No amount found.' };
	}
	const decimalCount = term.split(decimal).length - 1;
	const groupCount = group === decimal ? 0 : term.split(group).length - 1;
	if (decimalCount > 1) {
		return { value: null, ambiguous: false, error: 'Use one decimal mark.' };
	}
	let normalized = term;
	let ambiguous = false;
	const decimalAt = decimalCount === 1 ? term.lastIndexOf(decimal) : -1;
	if (decimalAt >= 0) {
		const fraction = term.slice(decimalAt + decimal.length);
		if (fraction.length === 0) {
			return { value: null, ambiguous: false, error: 'The decimal mark needs digits after it.' };
		}
		const integer = term.slice(0, decimalAt).split(group).join('');
		if (!integer) {
			return {
				value: null,
				ambiguous: false,
				error: 'The amount needs a digit before the decimal mark.'
			};
		}
		if (fraction.length === 3 && groupCount === 0) {
			// `1.234` is a thousand in one reading and a fraction in the other. Keep the
			// amount the person most likely meant, and say it was ambiguous.
			ambiguous = true;
			normalized = `${integer}${fraction}`;
		} else {
			normalized = `${integer}.${fraction}`;
		}
	} else if (groupCount > 0) {
		const parts = term.split(group);
		if (parts.slice(1).some((part) => part.length !== 3)) {
			// In English `2,50` is usually a typed German decimal; accept it rather than
			// making the person retype a value that has one obvious reading.
			if (groupCount === 1 && (parts[1]?.length ?? 0) <= 2) {
				normalized = `${parts[0] ?? ''}.${parts[1] ?? ''}`;
			} else {
				return {
					value: null,
					ambiguous: false,
					error: 'Grouped digits need three digits after each mark.'
				};
			}
		} else {
			if (groupCount === 1 && parts[1]?.length === 3) ambiguous = true;
			normalized = parts.join('');
		}
	} else if (term.includes('.') || term.includes(',')) {
		return { value: null, ambiguous: false, error: `Use ${decimal} as the decimal mark.` };
	}
	if (!/^\d+(\.\d+)?$/.test(normalized)) {
		return { value: null, ambiguous: false, error: 'Use digits with one decimal mark.' };
	}
	if (digits === 0 && /\.\d*[1-9]/.test(normalized)) {
		return { value: null, ambiguous: false, error: 'This currency has no decimals.' };
	}
	// Scaled in the text, so binary floating point cannot round the last digit the wrong way.
	const value = Number(`${normalized}e${digits}`);
	if (!Number.isFinite(value)) {
		return { value: null, ambiguous: false, error: 'That amount is too large.' };
	}
	return { value: Math.round(value), ambiguous, error: null };
}

/** Read a typed whole number, with or without the locale's grouping. Nothing is guessed. */
export function parseInteger(text: string, locale: string): ParsedAmount {
	const input = text.trim();
	if (!input) return { value: null, ambiguous: false, error: null };
	const { group } = separators(locale);
	const plain = input.replace(/\s/g, ' ').replace(MINUS, '-');
	const groups = new Set([' ', group.trim() ? group : ' ']);
	let digits: string | null = /^[+-]?\d+$/.test(plain) ? plain : null;
	for (const mark of groups) {
		const parts = plain.split(mark);
		if (
			/^[+-]?\d{1,3}$/.test(parts[0] ?? '') &&
			parts.slice(1).every((part) => /^\d{3}$/.test(part))
		)
			digits ??= parts.join('');
	}
	const value = Number(digits);
	if (digits === null || !Number.isSafeInteger(value)) {
		return { value: null, ambiguous: false, error: 'Use a whole number.' };
	}
	return { value: value === 0 ? 0 : value, ambiguous: false, error: null };
}
