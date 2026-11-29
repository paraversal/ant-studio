// kit:themes@1.1.0 — library file, do not edit. Update with: kit update themes
import type { Theme } from './core.ts';
import { mixHex } from './oklab.ts';
import { themeTokens } from './tokens.ts';

export type ApplyOptions = {
	/** The caller reads the app's reduced-motion setting. */
	reduced?: boolean;
	/** Startup applies without a fade. */
	instant?: boolean;
};

let style: HTMLStyleElement | undefined;
let shown: Record<string, string> | null = null;
let frame = 0;
let probe: HTMLElement | undefined;

function ensureStyle(): HTMLStyleElement {
	if (style) return style;
	style = document.createElement('style');
	style.id = 'kit-theme';
	document.head.append(style);
	return style;
}

function write(tokens: Record<string, string>): void {
	const declarations = Object.entries(tokens)
		.map(([name, value]) => `${name}: ${value};`)
		.join('\n');
	ensureStyle().textContent = declarations ? `:root:root { ${declarations} }` : '';
}

function read(name: string): string | null {
	if (!probe) {
		probe = document.createElement('span');
		probe.hidden = true;
		document.documentElement.append(probe);
	}
	probe.style.color = `var(${name})`;
	const value = getComputedStyle(probe).color.trim();
	return value || null;
}

/** The colours on screen, including an unfinished fade. */
function current(tokens: Set<string>): Record<string, string> {
	const result: Record<string, string> = {};
	for (const name of tokens) {
		const value = read(name);
		if (value) result[name] = value;
	}
	return result;
}

function load(theme: Theme | null): Record<string, string> {
	const tokens = theme ? themeTokens(theme) : {};
	write(tokens);
	return tokens;
}

/**
 * Put the theme's tokens in one style element. The first call and `instant` apply at once;
 * later calls glide from the colours that are on screen to the new ones in OKLab.
 */
export function applyTheme(theme: Theme | null, options: ApplyOptions = {}): void {
	if (typeof document === 'undefined') return;
	cancelAnimationFrame(frame);
	const before = style
		? current(
				new Set([...Object.keys(shown ?? {}), ...Object.keys(themeTokens(theme ?? emptyTheme()))])
			)
		: {};
	const after = load(theme);
	const names = new Set([...Object.keys(before), ...Object.keys(after)]);
	if (options.instant || !shown) {
		shown = after;
		return;
	}
	const from = before;
	const to = current(names);
	const missing = [...names].filter((name) => !from[name] || !to[name]);
	if (missing.length) {
		shown = after;
		return;
	}
	const duration = options.reduced ? 150 : 500;
	const start = performance.now();
	const step = (now: number): void => {
		const t = Math.min(1, (now - start) / duration);
		const eased = 1 - (1 - t) ** 3;
		const values: Record<string, string> = {};
		for (const name of names) values[name] = mixHex(from[name]!, to[name]!, eased);
		const declarations = Object.entries(values)
			.map(([name, value]) => `${name}: ${value};`)
			.join('\n');
		ensureStyle().textContent = `:root:root { ${declarations} }`;
		if (t < 1) frame = requestAnimationFrame(step);
		else {
			shown = after;
			write(after);
		}
	};
	frame = requestAnimationFrame(step);
}

/** Remove the theme; the app's own tokens show again. */
export function clearTheme(): void {
	if (typeof document === 'undefined') return;
	cancelAnimationFrame(frame);
	ensureStyle().textContent = '';
	shown = null;
}

function emptyTheme(): Theme {
	return { id: 'none', name: 'none', variant: 'light', palette: {}, roles: {} };
}
