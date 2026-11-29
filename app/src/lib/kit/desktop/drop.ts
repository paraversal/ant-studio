// kit:desktop@1.1.0 — library file, do not edit. Update with: kit update desktop
/// <reference types="vite/client" />

export type FileDrop = {
	paths: string[];
	names: string[];
	x: number | null;
	y: number | null;
};

export type DropHandlers = {
	over: (names: string[]) => void;
	leave: () => void;
	drop: (drop: FileDrop) => void;
};

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export type DropOptions = {
	bridgeUrl?: string;
	fetch?: FetchLike;
};

const nameOf = (path: string): string => path.split(/[\\/]/).pop() ?? path;

function isFileDrag(event: DragEvent): boolean {
	return event.dataTransfer?.types.includes('Files') ?? false;
}

function namesFrom(event: DragEvent): string[] {
	return [...(event.dataTransfer?.items ?? [])].map((item) => item.getAsFile()?.name ?? '');
}

async function upload(files: File[], options: DropOptions): Promise<string[]> {
	const fetchImpl = options.fetch ?? fetch;
	const paths = await Promise.all(
		files.map(async (file) => {
			const response = await fetchImpl(`${options.bridgeUrl ?? '/__bridge'}/upload`, {
				method: 'POST',
				headers: { 'X-Kit-Bridge': '1', 'X-Kit-Filename': file.name },
				body: file
			});
			if (!response.ok) throw new Error(`upload failed: ${response.status}`);
			const body = (await response.json()) as unknown;
			if (!body || typeof body !== 'object' || !('path' in body)) return file.name;
			const path = (body as { path?: unknown }).path;
			return typeof path === 'string' ? path : file.name;
		})
	);
	return paths;
}

/**
 * Listen for files dragged over the window. In Tauri the paths come from the webview; in a
 * browser they are uploaded to the dev bridge, which returns the paths the app can read.
 */
export function onFileDrop(handlers: DropHandlers, options: DropOptions = {}): () => void {
	let stop: (() => void) | undefined;
	let disposed = false;
	// Tauri's own flag. `__TAURI_INTERNALS__` isn't one: the dev bridge installs that too.
	if ((window as Window & { isTauri?: boolean }).isTauri === true) {
		const isMac = /Mac/i.test(navigator.userAgent);
		const scale = (): number =>
			isMac || typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1;
		void import('@tauri-apps/api/webview')
			.then(({ getCurrentWebview }) =>
				getCurrentWebview().onDragDropEvent(({ payload }) => {
					if (payload.type === 'leave') {
						handlers.leave();
						return;
					}
					const x = payload.position.x / scale();
					const y = payload.position.y / scale();
					if (payload.type === 'enter' || payload.type === 'over') {
						handlers.over(payload.type === 'enter' ? payload.paths.map(nameOf) : []);
						return;
					}
					handlers.drop({
						paths: payload.paths,
						names: payload.paths.map(nameOf),
						x,
						y
					});
				})
			)
			.then((unlisten) => {
				if (disposed) unlisten();
				else stop = unlisten;
			})
			.catch((cause: unknown) => console.warn('desktop: drag-drop listener unavailable', cause));
		return () => {
			disposed = true;
			stop?.();
		};
	}

	const over = (event: DragEvent): void => {
		if (!isFileDrag(event)) return;
		event.preventDefault();
		if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
		handlers.over(namesFrom(event).filter(Boolean));
	};
	const leave = (event: DragEvent): void => {
		if (event.relatedTarget === null) handlers.leave();
	};
	const drop = (event: DragEvent): void => {
		if (!isFileDrag(event)) return;
		event.preventDefault();
		const files = [...(event.dataTransfer?.files ?? [])];
		const names = files.map((file) => file.name);
		const x = event.clientX;
		const y = event.clientY;
		handlers.leave();
		// The bridge exists only in development; a production web build gets the names.
		const paths = import.meta.env.DEV ? upload(files, options) : Promise.resolve(names);
		void paths.catch(() => names).then((paths) => handlers.drop({ paths, names, x, y }));
	};
	window.addEventListener('dragover', over);
	window.addEventListener('dragleave', leave);
	window.addEventListener('drop', drop);
	return () => {
		window.removeEventListener('dragover', over);
		window.removeEventListener('dragleave', leave);
		window.removeEventListener('drop', drop);
	};
}

/** Whether the event is a file drag; exported for the overlay's own tests. */
export { isFileDrag };
