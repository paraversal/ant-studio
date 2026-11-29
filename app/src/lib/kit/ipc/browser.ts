// kit:ipc@1.0.0 — library file, do not edit. Update with: kit update ipc
/// <reference types="vite/client" />

import type { AppError } from './client.ts';
import { isAppError } from './client.ts';

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export type EventSourceLike = {
	addEventListener(type: 'message', listener: (event: { data: string }) => void): void;
};

export type EventSourceConstructor = new (url: string) => EventSourceLike;

export type BrowserBridgeOptions = {
	bridgeUrl?: string;
	fetch?: FetchLike;
	eventSource?: EventSourceConstructor;
};

export type BrowserBridge = {
	invoke: (command: string, args?: Record<string, unknown>) => Promise<unknown>;
	transformCallback: (callback: (payload: unknown) => void, once?: boolean) => number;
	source: EventSourceLike | undefined;
};

type Internals = {
	invoke: (command: string, args?: Record<string, unknown>) => Promise<unknown>;
	transformCallback: (callback: (payload: unknown) => void, once?: boolean) => number;
	unregisterCallback: (id: number) => void;
	runCallback: (id: number, payload: unknown) => void;
	callbacks: Map<number, (payload: unknown) => void>;
};

/**
 * Install the dev bridge as the Tauri IPC transport. The app calls this only in a dev
 * build and only outside Tauri; the generated bindings then run unchanged.
 */
export function installBrowserBridge(options: BrowserBridgeOptions = {}): BrowserBridge {
	if (!import.meta.env.DEV) {
		throw new Error('installBrowserBridge is only available in a dev build');
	}
	const bridgeUrl = options.bridgeUrl ?? '/__bridge';
	const fetchImpl = options.fetch ?? fetch;
	const callbacks = new Map<number, (payload: unknown) => void>();
	const listeners = new Map<string, Set<number>>();
	let nextCallback = 1;

	const transformCallback = (callback: (payload: unknown) => void, once = false): number => {
		const id = nextCallback++;
		callbacks.set(
			id,
			once
				? (payload) => {
						callbacks.delete(id);
						callback(payload);
					}
				: callback
		);
		return id;
	};

	const unregisterCallback = (id: number): void => {
		callbacks.delete(id);
	};

	const runCallback = (id: number, payload: unknown): void => {
		callbacks.get(id)?.(payload);
	};

	const unavailable = (): AppError => ({
		code: 'INTERNAL',
		message: 'The dev bridge is not running. Start it with: bun run dev:browser',
		details: { command: 'bun run dev:browser' },
		retryable: false
	});

	const invoke = async (command: string, args: Record<string, unknown> = {}): Promise<unknown> => {
		if (command === 'plugin:event|listen') {
			const event = args.event;
			const handler = args.handler;
			if (typeof event !== 'string' || typeof handler !== 'number') {
				throw unavailable();
			}
			const ids = listeners.get(event) ?? new Set<number>();
			ids.add(handler);
			listeners.set(event, ids);
			return handler;
		}
		if (command === 'plugin:event|unlisten') {
			const event = args.event;
			const id = args.eventId;
			if (typeof event === 'string' && typeof id === 'number') {
				listeners.get(event)?.delete(id);
			}
			return null;
		}
		if (command.startsWith('plugin:event|')) {
			throw unavailable();
		}

		let response: Response;
		try {
			response = await fetchImpl(`${bridgeUrl}/invoke`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json', 'X-Kit-Bridge': '1' },
				body: JSON.stringify({ cmd: command, args })
			});
		} catch {
			throw unavailable();
		}
		if (!response.ok) {
			let body: unknown;
			try {
				body = await response.json();
			} catch {
				throw unavailable();
			}
			throw isAppError(body) ? body : unavailable();
		}
		return response.json();
	};

	const source: EventSourceLike | undefined = options.eventSource
		? new options.eventSource(`${bridgeUrl}/events`)
		: typeof EventSource === 'undefined'
			? undefined
			: new EventSource(`${bridgeUrl}/events`);

	source?.addEventListener('message', (message) => {
		let data: unknown;
		try {
			data = JSON.parse(message.data);
		} catch {
			return;
		}
		if (typeof data !== 'object' || data === null || !('event' in data)) return;
		const event = data.event;
		if (typeof event !== 'string') return;
		const payload = 'payload' in data ? data.payload : undefined;
		const ids = listeners.get(event);
		if (!ids) return;
		for (const id of [...ids]) {
			runCallback(id, { event, id, payload });
		}
	});

	const internals: Internals = {
		invoke,
		transformCallback,
		unregisterCallback,
		runCallback,
		callbacks
	};
	Object.defineProperty(window, '__TAURI_INTERNALS__', { value: internals, configurable: true });
	Object.defineProperty(window, '__TAURI_EVENT_PLUGIN_INTERNALS__', {
		value: {
			unregisterListener: (event: string, id: number) => {
				listeners.get(event)?.delete(id);
				unregisterCallback(id);
			}
		},
		configurable: true
	});

	return { invoke, transformCallback, source };
}
