// kit:ui@1.2.0 — library file, do not edit. Update with: kit update ui
export type ToastTone = 'info' | 'done' | 'problem';

export type ToastAction = {
	label: string;
	run: () => void;
};

export type ToastItem = {
	id: number;
	text: string;
	tone: ToastTone;
	action?: ToastAction;
};

let next = 0;
const timers = new Map<number, ReturnType<typeof setTimeout>>();

export const toasts = $state<{ items: ToastItem[] }>({ items: [] });

/** Show a short message. At most three are on screen; the oldest leaves first. */
export function showToast(
	text: string,
	options: { tone?: ToastTone; action?: ToastAction; duration?: number } = {}
): number {
	const id = next++;
	const item: ToastItem = {
		id,
		text,
		tone: options.tone ?? 'info',
		action: options.action
	};
	toasts.items = [...toasts.items.slice(-2), item];
	const timer = setTimeout(() => dismissToast(id), options.duration ?? 3000);
	timers.set(id, timer);
	return id;
}

export function dismissToast(id: number): void {
	const timer = timers.get(id);
	if (timer) clearTimeout(timer);
	timers.delete(id);
	toasts.items = toasts.items.filter((item) => item.id !== id);
}

export function clearToasts(): void {
	for (const timer of timers.values()) clearTimeout(timer);
	timers.clear();
	toasts.items = [];
}
