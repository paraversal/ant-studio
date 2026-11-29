// kit:motion@1.0.1 — library file, do not edit. Update with: kit update motion
import type { MotionChoices, Strength } from './define.ts';
import { isPlayful, type Level } from './level.ts';

export type { Level } from './level.ts';
export { isPlayful } from './level.ts';

export const motion = $state<{ system: boolean; setting: boolean | null }>({
	system: false,
	setting: null
});

let choices: MotionChoices | null = null;
let testOff = false;

/** Install the app's owned table. Call this from `src/lib/motion/choices.ts`. */
export function useMotion(next: MotionChoices): void {
	choices = next;
}

export function motionChoices(): MotionChoices {
	if (!choices) {
		throw new Error('motion: call useMotion() from src/lib/motion/choices.ts before rendering');
	}
	return choices;
}

export const reduced = (): boolean => motion.setting ?? motion.system;

function attribute(): void {
	if (typeof document === 'undefined') return;
	document.documentElement.dataset.motion = reduced() ? 'reduced' : 'full';
}

/** Follow the system preference, and write it for CSS. Returns a disposer. */
export function watchReducedMotion(): () => void {
	if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
		attribute();
		return () => {};
	}
	const query = window.matchMedia('(prefers-reduced-motion: reduce)');
	const apply = (): void => {
		motion.system = query.matches;
		attribute();
	};
	apply();
	query.addEventListener('change', apply);
	return () => query.removeEventListener('change', apply);
}

/** Settings → Display. `null` follows the system again. */
export function setMotionSetting(setting: boolean | null): void {
	motion.setting = setting;
	attribute();
}

/** How an idea moves. `strength` overrides the table, as the trial page does. */
export function level(name: string, strength?: Strength): Level {
	if (testOff) return 'off';
	const idea = motionChoices().ideas[name];
	if (!idea) throw new Error(`motion: unknown idea ${name}`);
	const pick = strength ?? (reduced() ? idea.reduced : idea.full);
	return pick === 'skip' ? 'off' : pick;
}

/** Tests use this so a suite does not inherit the machine's motion preference or a clock. */
export function setMotionForTests(mode: 'off' | 'reset'): void {
	testOff = mode === 'off';
}
