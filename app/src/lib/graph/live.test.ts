import { describe, expect, it } from 'vitest';
import { reloadDecision } from './live';

describe('live reload decision', () => {
	it('ignores the first version and an unchanged version', () => {
		expect(reloadDecision(null, 4, false)).toBe('ignore');
		expect(reloadDecision(4, 4, true)).toBe('ignore');
	});

	it('reloads a clean draft and prompts over a dirty one', () => {
		expect(reloadDecision(4, 5, false)).toBe('reload');
		expect(reloadDecision(4, 5, true)).toBe('prompt');
	});
});
