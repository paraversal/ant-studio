import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildIndex } from '$kit/themes/core.ts';
import { themeTokens } from '$kit/themes/tokens.ts';
import { checkContrast, defaultContrastPairs } from '$kit/tokens';

const source = join(import.meta.dirname, '../../../crates/kit-themes/tests/conformance');
const read = (path: string) => JSON.parse(readFileSync(join(source, path), 'utf8'));
const schemes: Record<string, unknown> = {};
for (const id of ['day', 'extra', 'masked', 'night']) schemes[id] = read(`schemes/${id}.json`);
const index = buildIndex({
	roles: read('roles.json'),
	defaults: read('defaults.json'),
	current: read('state/current.json'),
	schemes
});

describe('conformance theme contrast', () => {
	it('reports every theme that misses a contrast pair', () => {
		expect(index.themes.length).toBeGreaterThan(0);
		for (const theme of index.themes) {
			const tokens = themeTokens(theme);
			const roles = Object.fromEntries(
				Object.entries(tokens)
					.filter(([name]) => name.startsWith('--color-'))
					.map(([name, value]) => [name.replace('--color-', ''), value])
			);
			const failures = checkContrast(roles, defaultContrastPairs);
			if (failures.length > 0) console.warn(`${theme.id}: ${failures.join(', ')}`);
		}
	});
});
