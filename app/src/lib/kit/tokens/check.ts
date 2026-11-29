// kit:tokens@1.0.0 — library file, do not edit. Update with: kit update tokens
export type SourceFile = {
	path: string;
	content: string;
};

export type TokenUse = {
	file: string;
	token: string;
};

export type ContrastPair = {
	fg: string;
	bg: string;
	min: number;
};

export const defaultContrastPairs: readonly ContrastPair[] = [
	{ fg: 'fg', bg: 'bg', min: 4.5 },
	{ fg: 'fg', bg: 'surface', min: 4.5 },
	{ fg: 'fg-muted', bg: 'bg', min: 4.5 },
	{ fg: 'fg-muted', bg: 'surface', min: 4.5 },
	{ fg: 'link', bg: 'bg', min: 4.5 },
	{ fg: 'error', bg: 'bg', min: 4.5 },
	{ fg: 'on-accent', bg: 'accent', min: 4.5 },
	{ fg: 'accent', bg: 'bg', min: 3 },
	{ fg: 'border', bg: 'field', min: 3 }
];

export function definedTokens(css: string): Set<string> {
	return new Set([...css.matchAll(/(--[\w-]+)\s*:/g)].map((match) => match[1] ?? ''));
}

export function checkTokenUse(files: SourceFile[], defined: Set<string>): TokenUse[] {
	const failures: TokenUse[] = [];
	for (const file of files) {
		const own = new Set<string>();
		for (const match of file.content.matchAll(/(--[\w-]+)\s*:/g)) {
			if (match[1]) own.add(match[1]);
		}
		for (const match of file.content.matchAll(/style:(--[\w-]+)=/g)) {
			if (match[1]) own.add(match[1]);
		}
		for (const match of file.content.matchAll(/setProperty\(['"](--[\w-]+)['"]/g)) {
			if (match[1]) own.add(match[1]);
		}
		for (const match of file.content.matchAll(/var\((--[\w-]+)(?![{$\w-])/g)) {
			const token = match[1];
			if (token && !defined.has(token) && !own.has(token)) {
				failures.push({ file: file.path, token });
			}
		}
	}
	return failures;
}

export function contrast(a: string, b: string): number {
	const first = relativeLuminance(a);
	const second = relativeLuminance(b);
	const light = Math.max(first, second);
	const dark = Math.min(first, second);
	return (light + 0.05) / (dark + 0.05);
}

export function checkContrast(
	values: Record<string, string>,
	pairs: readonly ContrastPair[] = defaultContrastPairs
): string[] {
	const failures: string[] = [];
	for (const pair of pairs) {
		const foreground = values[pair.fg];
		const background = values[pair.bg];
		if (!foreground || !background) {
			failures.push(`${pair.fg}/${pair.bg}: missing value`);
			continue;
		}
		const ratio = contrast(foreground, background);
		if (ratio < pair.min) {
			failures.push(`${pair.fg}/${pair.bg}: ${ratio.toFixed(2)} (needs ${pair.min})`);
		}
	}
	return failures;
}

function relativeLuminance(color: string): number {
	const [r, g, b] = parseHex(color);
	const channel = (value: number): number => {
		const v = value / 255;
		return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
	};
	return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

function parseHex(color: string): [number, number, number] {
	const value = color.trim();
	const short = /^#([0-9a-f]{3})$/i.exec(value);
	if (short && short[1]) {
		const digits = short[1];
		const r = digits.charAt(0);
		const g = digits.charAt(1);
		const b = digits.charAt(2);
		return [Number.parseInt(r + r, 16), Number.parseInt(g + g, 16), Number.parseInt(b + b, 16)];
	}
	const long = /^#([0-9a-f]{6})$/i.exec(value);
	if (long && long[1]) {
		const digits = long[1];
		return [
			Number.parseInt(digits.slice(0, 2), 16),
			Number.parseInt(digits.slice(2, 4), 16),
			Number.parseInt(digits.slice(4, 6), 16)
		];
	}
	throw new Error(`not a hex colour: ${color}`);
}
