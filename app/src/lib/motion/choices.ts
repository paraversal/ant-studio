import { defineMotion } from '$kit/motion/define.ts';
import { useMotion } from '$kit/motion/mode.svelte.ts';

// The starter table. Change a pick here; docs/design/motion.md must say the same.
export const MOTION = defineMotion({
	page: {
		code: 'A1',
		label: 'Switching pages',
		full: 'regular',
		reduced: 'regular'
	},
	panel: {
		code: 'A2',
		label: 'Panels',
		strengths: ['regular', 'playful', 'skip'],
		full: 'regular',
		reduced: 'skip'
	},
	press: {
		code: 'A3',
		label: 'Pressing buttons',
		full: 'playful',
		reduced: 'regular'
	},
	segmented: {
		code: 'A4',
		label: 'Segmented controls',
		full: 'playful',
		reduced: 'regular'
	},
	number: {
		code: 'A5',
		label: 'Changing numbers',
		full: 'playful',
		reduced: 'regular'
	},
	fieldError: {
		code: 'A6',
		label: 'Errors in fields',
		full: 'playful',
		reduced: 'regular'
	},
	toast: {
		code: 'A7',
		label: 'A message arriving',
		full: 'regular',
		reduced: 'regular'
	},
	rowIn: {
		code: 'B1',
		label: 'A new row',
		full: 'regular',
		reduced: 'regular'
	},
	rowOut: {
		code: 'B2',
		label: 'Deleting a row',
		full: 'regular',
		reduced: 'regular'
	},
	filter: {
		code: 'B3',
		label: 'Filters and search',
		full: 'regular',
		reduced: 'regular'
	},
	big: {
		code: 'E1',
		label: 'The big moment',
		strengths: ['regular', 'playful', 'big'],
		full: 'big',
		reduced: 'regular'
	}
});

useMotion(MOTION);
