// kit:motion@1.0.1 — library file, do not edit. Update with: kit update motion
export type EasingName =
	| 'ease-out'
	| 'ease-in'
	| 'spring-soft'
	| 'spring-bouncy'
	| 'motion-instant'
	| 'motion-quick'
	| 'motion-normal'
	| 'motion-slow';

const FALLBACK: Record<string, string> = {
	'ease-out': 'cubic-bezier(0.2, 0.8, 0.2, 1)',
	'ease-in': 'cubic-bezier(0.5, 0, 0.8, 0.3)',
	'spring-soft': 'cubic-bezier(0.3, 1.25, 0.5, 1)',
	'spring-bouncy': 'cubic-bezier(0.3, 1.8, 0.5, 1)'
};

const DURATION_FALLBACK: Record<string, number> = {
	'motion-instant': 90,
	'motion-quick': 160,
	'motion-normal': 240,
	'motion-slow': 480
};

const cache = new Map<string, string>();
const durations = new Map<string, number>();

/** The easing token as the Web Animations API needs it, with a fallback for old webviews. */
export function easing(name: EasingName): string {
	let value = cache.get(name);
	if (value !== undefined) return value;
	let css = '';
	if (typeof document !== 'undefined') {
		css = getComputedStyle(document.documentElement).getPropertyValue(`--${name}`).trim();
	}
	value = css || FALLBACK[name] || 'ease-out';
	if (value.startsWith('linear(')) {
		const supported =
			typeof CSS !== 'undefined' &&
			typeof CSS.supports === 'function' &&
			CSS.supports('animation-timing-function', value);
		if (!supported) value = FALLBACK[name] ?? 'cubic-bezier(0.2, 0.8, 0.2, 1)';
	}
	cache.set(name, value);
	return value;
}

/** Svelte transitions take a function; this follows a spring token closely enough. */
export function springFn(t: number, bounce = 1.25): number {
	const settled = 1 - Math.pow(1 - t, 3);
	return settled + Math.sin(Math.PI * t) * (bounce - 1) * (1 - t);
}

export function ms(name: keyof typeof DURATION_FALLBACK | number): number {
	if (typeof name === 'number') return name;
	const cached = durations.get(name);
	if (cached !== undefined) return cached;
	let value = '';
	if (typeof document !== 'undefined') {
		value = getComputedStyle(document.documentElement).getPropertyValue(`--${name}`).trim();
	}
	const parsed = Number.parseFloat(value);
	const result = Number.isFinite(parsed)
		? value.endsWith('ms')
			? parsed
			: parsed * 1000
		: (DURATION_FALLBACK[name] ?? 0);
	durations.set(name, result);
	return result;
}

export function wait(duration: number | keyof typeof DURATION_FALLBACK): Promise<void> {
	const { promise, resolve } = Promise.withResolvers<void>();
	setTimeout(resolve, ms(duration));
	return promise;
}

export function clearEasingCache(): void {
	cache.clear();
	durations.clear();
}
