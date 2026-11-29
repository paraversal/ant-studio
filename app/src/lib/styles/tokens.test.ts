import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkContrast, checkTokenUse, definedTokens, defaultContrastPairs } from '$kit/tokens';
import { colorTokens, tokens } from '$kit/tokens';

const src = join(import.meta.dirname, '../..');
const read = (path: string) => readFileSync(join(src, path), 'utf8');
const tokenCss = read('lib/styles/tokens.css');
const baseCss = read('lib/kit/tokens/base.css');
const formsCss = read('lib/kit/tokens/forms.css');
const defined = new Set([
	...definedTokens(tokenCss),
	...definedTokens(baseCss),
	...definedTokens(formsCss)
]);
const light = valuesIn(/:root\s*\{([\s\S]*?)\}/.exec(tokenCss)?.[1] ?? '');
const dark = valuesIn(/:root\[data-appearance='dark'\]\s*\{([\s\S]*?)\}/.exec(tokenCss)?.[1] ?? '');
const sources = walk(src).filter((path) => /\.(svelte|css)$/.test(path));

describe('design tokens', () => {
	it('defines every contract token in light', () => {
		const lightDefined = definedTokens(/:root\s*\{([\s\S]*?)\}/.exec(tokenCss)?.[1] ?? '');
		const missing = tokens.filter((token) => !lightDefined.has(token.name));
		expect(missing.map((token) => token.name)).toEqual([]);
	});

	it('defines every colour role in dark', () => {
		const darkDefined = definedTokens(
			/:root\[data-appearance='dark'\]\s*\{([\s\S]*?)\}/.exec(tokenCss)?.[1] ?? ''
		);
		const missing = colorTokens.filter((token) => !darkDefined.has(token.name));
		expect(missing.map((token) => token.name)).toEqual([]);
	});

	it('passes the contrast pairs in light and dark', () => {
		expect(checkContrast(light, defaultContrastPairs)).toEqual([]);
		expect(checkContrast(dark, defaultContrastPairs)).toEqual([]);
	});

	for (const path of sources) {
		it(`${path} only uses defined tokens`, () => {
			expect(checkTokenUse([{ path, content: readFileSync(path, 'utf8') }], defined)).toEqual([]);
		});
	}
});

function valuesIn(block: string): Record<string, string> {
	const values: Record<string, string> = {};
	for (const match of block.matchAll(/(--color-([\w-]+))\s*:\s*([^;]+);/g)) {
		if (match[2] && match[3]) values[match[2]] = match[3].trim();
	}
	return values;
}

function walk(dir: string): string[] {
	const files: string[] = [];
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		const path = join(dir, entry.name);
		if (entry.isDirectory()) files.push(...walk(path));
		else if (entry.isFile()) files.push(path);
	}
	return files;
}
