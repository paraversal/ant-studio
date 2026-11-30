import { describe, expect, it } from 'vitest';
import { auditStamp, auditTime } from './time';

describe('audit time helpers', () => {
	const now = new Date(2026, 10, 30, 14, 0, 0);

	it('formats missing timestamps as an em dash', () => {
		expect(auditTime(null, now)).toBe('—');
		expect(auditTime(undefined, now)).toBe('—');
	});

	it('uses clock time for today and calendar label for earlier days', () => {
		const earlierToday = new Date(2026, 10, 30, 9, 15, 0).getTime();
		const yesterday = new Date(2026, 10, 29, 18, 30, 0).getTime();

		expect(auditTime(earlierToday, now)).toMatch(/09:15/);
		expect(auditTime(yesterday, now)).toBe('Yesterday');
		expect(auditStamp(earlierToday, now)).toMatch(/09:15/);
		expect(auditStamp(yesterday, now)).toMatch(/^Yesterday, /);
	});
});
