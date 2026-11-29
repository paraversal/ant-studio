// kit:motion@1.0.1 — library file, do not edit. Update with: kit update motion
import { cubicOut } from 'svelte/easing';
import type { TransitionConfig } from 'svelte/transition';
import { easing, springFn } from './easing.ts';
import { isPlayful, type Level } from './level.ts';

const NONE: TransitionConfig = { duration: 0 };
const fade = (duration = 140): TransitionConfig => ({
	duration,
	css: (t) => `opacity: ${t}`
});

/** Run a transition only when motion is not off. */
function allowed(level: Level): boolean {
	return level !== 'off';
}

export function page(_node: Element, { level }: { level: Level }): TransitionConfig {
	if (!allowed(level)) return NONE;
	const rise = isPlayful(level) ? 10 : 6;
	return {
		duration: isPlayful(level) ? 320 : 180,
		easing: isPlayful(level) ? (t) => springFn(t, 1.08) : cubicOut,
		css: (t, u) => `opacity: ${Math.min(1, t * 1.6)}; transform: translateY(${u * rise}px)`
	};
}

export function rowIn(node: Element, { level }: { level: Level }): TransitionConfig {
	if (!allowed(level)) return NONE;
	const height = (node as HTMLElement).offsetHeight;
	const sweep = node.querySelector<HTMLElement>('.sweep');
	if (sweep && isPlayful(level)) {
		sweep.animate(
			[
				{ transform: 'scaleX(0)', opacity: 1 },
				{ transform: 'scaleX(1)', opacity: 1, offset: 0.35 },
				{ transform: 'scaleX(1)', opacity: 0 }
			],
			{ duration: 1100, easing: easing('ease-out'), fill: 'both' }
		);
	}
	return {
		duration: 200,
		easing: cubicOut,
		css: (t) => `opacity: ${t}; height: ${t * height}px; overflow: hidden`
	};
}

export function rowOut(node: Element, { level }: { level: Level }): TransitionConfig {
	if (!allowed(level)) return NONE;
	const height = (node as HTMLElement).offsetHeight;
	const strike = isPlayful(level);
	const line = node.querySelector<HTMLElement>('.strike');
	if (strike && line) {
		line.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], {
			duration: 220,
			easing: easing('ease-out'),
			fill: 'forwards'
		});
	}
	return {
		duration: strike ? 480 : 200,
		css: (t) => {
			const shown = strike ? Math.min(1, t * 2) : t;
			return `opacity: ${shown}; height: ${shown * height}px; overflow: hidden`;
		}
	};
}

export function panelIn(_node: Element, { level }: { level: Level }): TransitionConfig {
	if (!allowed(level)) return NONE;
	const playful = isPlayful(level);
	const from = playful ? 28 : 16;
	return {
		duration: playful ? 340 : 200,
		easing: playful ? (t) => springFn(t, 1.06) : cubicOut,
		css: (t, u) => `opacity: ${Math.min(1, t * 2)}; transform: translateX(${u * from}px)`
	};
}

export function panelOut(_node: Element, { level }: { level: Level }): TransitionConfig {
	if (!allowed(level)) return NONE;
	return {
		duration: 120,
		css: (t, u) => `opacity: ${t}; transform: translateX(${u * 10}px)`
	};
}

export function pop(_node: Element, { level }: { level: Level }): TransitionConfig {
	if (!allowed(level)) return NONE;
	return {
		duration: isPlayful(level) ? 280 : 160,
		easing: isPlayful(level) ? (t) => springFn(t, 1.08) : cubicOut,
		css: (t) => `opacity: ${Math.min(1, t * 1.8)}; transform: scale(${0.96 + 0.04 * t})`
	};
}

/** A press answers with a small transform, never by delaying the action. */
export function press(node: HTMLElement, getLevel: () => Level) {
	let pressed = false;
	const down = (): void => {
		pressed = true;
		if (!isPlayful(getLevel()) || typeof node.animate !== 'function') return;
		node.animate([{ transform: 'scale(1)' }, { transform: 'scale(0.94, 0.9)' }], {
			duration: 90,
			easing: easing('ease-out'),
			fill: 'forwards'
		});
	};
	const up = (): void => {
		if (!pressed) return;
		pressed = false;
		if (!isPlayful(getLevel()) || typeof node.animate !== 'function') return;
		node.getAnimations?.().forEach((animation) => animation.cancel());
		node.animate([{ transform: 'scale(0.94, 0.9)' }, { transform: 'scale(1)' }], {
			duration: 380,
			easing: easing('spring-bouncy')
		});
	};
	node.addEventListener('pointerdown', down);
	node.addEventListener('pointerup', up);
	node.addEventListener('pointerleave', up);
	node.addEventListener('pointercancel', up);
	return {
		destroy() {
			node.removeEventListener('pointerdown', down);
			node.removeEventListener('pointerup', up);
			node.removeEventListener('pointerleave', up);
			node.removeEventListener('pointercancel', up);
		}
	};
}

export function shake(node: Element, level: Level): void {
	if (!isPlayful(level) || typeof node.animate !== 'function') return;
	node.animate(
		[
			{ transform: 'translateX(0)' },
			{ transform: 'translateX(-5px)' },
			{ transform: 'translateX(4px)' },
			{ transform: 'translateX(-2px)' },
			{ transform: 'translateX(0)' }
		],
		{ duration: 280, easing: easing('ease-out') }
	);
}

/** A highlight moving between two measured places (sidebar, segmented control). */
export function travel(
	node: HTMLElement,
	from: { left: number; top: number; width: number; height: number },
	to: { left: number; top: number; width: number; height: number },
	level: Level
): void {
	if (!allowed(level) || typeof node.animate !== 'function') return;
	const dx = from.left - to.left;
	const dy = from.top - to.top;
	const sx = from.width / Math.max(1, to.width);
	if (!dx && !dy && sx === 1) return;
	node.animate(
		[
			{ transform: `translate(${dx}px, ${dy}px) scaleX(${sx})` },
			{ transform: 'translate(0, 0) scaleX(1)' }
		],
		{
			duration: isPlayful(level) ? 340 : 180,
			easing: isPlayful(level) ? easing('spring-soft') : easing('ease-out')
		}
	);
}

/** A ghost copy of an element flying to a target, then removed. */
export function flight(
	from: Element,
	to: Element,
	{ level, label }: { level: Level; label?: string }
): void {
	if (!allowed(level) || typeof document === 'undefined') return;
	const start = from.getBoundingClientRect();
	const end = to.getBoundingClientRect();
	const ghost = document.createElement('div');
	ghost.textContent = label ?? '';
	ghost.setAttribute('aria-hidden', 'true');
	ghost.style.cssText = `position:fixed;left:${start.left}px;top:${start.top}px;width:${start.width}px;height:${start.height}px;pointer-events:none;z-index:1000;background:var(--color-accent);color:var(--color-on-accent);border-radius:var(--radius-m);display:grid;place-items:center;transform-origin:top left;`;
	document.body.append(ghost);
	const dx = end.left + end.width / 2 - (start.left + start.width / 2);
	const dy = end.top + end.height / 2 - (start.top + start.height / 2);
	const sx = end.width / Math.max(1, start.width);
	const sy = end.height / Math.max(1, start.height);
	const animation = ghost.animate(
		[
			{ transform: 'translate(0, 0) scale(1)', opacity: 1 },
			{ transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`, opacity: 0.2 }
		],
		{
			duration: isPlayful(level) ? 480 : 240,
			easing: isPlayful(level) ? easing('spring-soft') : easing('ease-out')
		}
	);
	const remove = (): void => ghost.remove();
	animation?.finished.then(remove).catch(remove);
	setTimeout(remove, 700);
}

/** Draw a stroke by wiping it in with clip-path; no layout property moves. */
export function draw(node: SVGElement, level: Level): void {
	if (!allowed(level) || typeof node.animate !== 'function') return;
	node.animate([{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0 0 0)' }], {
		duration: isPlayful(level) ? 360 : 180,
		easing: easing('ease-out'),
		fill: 'backwards'
	});
}

export type BurstOptions = {
	from?: { x: number; y: number } | Element;
	count?: number;
	level: Level;
	spread?: number;
	label?: string;
};

/** Confetti on a canvas that exists only while pieces fall. */
export function confetti(options: BurstOptions): void {
	if (typeof document === 'undefined' || options.level === 'off' || options.level === 'regular') {
		return;
	}
	const { count = 80, spread = 1 } = options;
	const canvas = document.createElement('canvas');
	const ratio = typeof devicePixelRatio === 'number' ? devicePixelRatio : 1;
	canvas.width = innerWidth * ratio;
	canvas.height = innerHeight * ratio;
	canvas.style.cssText =
		'position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:1000';
	canvas.setAttribute('aria-hidden', 'true');
	document.body.append(canvas);
	const context = canvas.getContext('2d');
	if (!context) {
		canvas.remove();
		return;
	}
	context.scale(ratio, ratio);
	const origin = options.from
		? options.from instanceof Element
			? (() => {
					const rect = options.from.getBoundingClientRect();
					return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
				})()
			: options.from
		: { x: innerWidth / 2, y: innerHeight / 2 };
	const colors = ['series-1', 'series-2', 'series-3', 'series-4', 'series-5'].map((name) => {
		canvas.style.color = `var(--color-${name})`;
		return getComputedStyle(canvas).color || 'currentColor';
	});
	const pieces = Array.from({ length: count }, (_, index) => ({
		x: origin.x,
		y: origin.y,
		vx: (Math.random() - 0.5) * 12 * spread,
		vy: -6 - Math.random() * 9,
		angle: Math.random() * Math.PI,
		spin: (Math.random() - 0.5) * 0.35,
		size: 4 + Math.random() * 5,
		color: colors[index % colors.length] ?? colors[0] ?? 'currentColor'
	}));
	const startedAt = performance.now();
	const lifetime = 2200;
	const frame = (now: number): void => {
		context.clearRect(0, 0, innerWidth, innerHeight);
		const age = now - startedAt;
		for (const piece of pieces) {
			piece.vy += 0.32;
			piece.vx *= 0.985;
			piece.x += piece.vx;
			piece.y += piece.vy;
			piece.angle += piece.spin;
			context.save();
			context.globalAlpha = Math.max(0, 1 - age / lifetime);
			context.translate(piece.x, piece.y);
			context.rotate(piece.angle);
			context.fillStyle = piece.color;
			context.fillRect(-piece.size / 2, -piece.size / 4, piece.size, piece.size / 2);
			context.restore();
		}
		if (age < lifetime) requestAnimationFrame(frame);
		else canvas.remove();
	};
	requestAnimationFrame(frame);
	setTimeout(() => canvas.remove(), lifetime + 400);
}

/** A framework-free number tween. Returns a cancel function. */
export function tween(
	from: number,
	to: number,
	duration: number,
	onFrame: (value: number) => void
): () => void {
	if (duration <= 0 || from === to) {
		onFrame(to);
		return () => {};
	}
	const raf =
		typeof requestAnimationFrame === 'function'
			? requestAnimationFrame
			: (callback: FrameRequestCallback) =>
					Number(setTimeout(() => callback(performance.now()), 16));
	const start = performance.now();
	let frame = 0;
	const step = (now: number): void => {
		const t = Math.min(1, (now - start) / duration);
		onFrame(from + (to - from) * (1 - Math.pow(1 - t, 3)));
		if (t < 1) frame = raf(step);
	};
	frame = raf(step);
	return () => {
		if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(frame);
		else clearTimeout(frame);
	};
}
