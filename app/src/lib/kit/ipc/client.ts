// kit:ipc@1.0.0 — library file, do not edit. Update with: kit update ipc
/** A failed command. `code` is stable; `message` is for people. */
export type AppError = {
	code: string;
	message: string;
	details?: unknown;
	retryable: boolean;
};

/** Mirrors the result shape tauri-specta emits with `ErrorHandlingMode::Result`. */
export type Result<T> = { status: 'ok'; data: T } | { status: 'error'; error: AppError };

export class IpcError extends Error {
	readonly error: AppError;

	constructor(error: AppError) {
		super(error.message);
		this.name = 'IpcError';
		this.error = error;
	}

	get code(): string {
		return this.error.code;
	}

	get retryable(): boolean {
		return this.error.retryable;
	}
}

export function isAppError(value: unknown): value is AppError {
	if (typeof value !== 'object' || value === null) return false;
	const candidate = value as Record<string, unknown>;
	return (
		typeof candidate.code === 'string' &&
		typeof candidate.message === 'string' &&
		typeof candidate.retryable === 'boolean'
	);
}

function internalError(cause: unknown): AppError {
	console.error('ipc: unexpected failure', cause);
	return {
		code: 'INTERNAL',
		message: 'Unexpected error. Check the logs for details.',
		details: null,
		retryable: false
	};
}

/** Resolve a command result; every failure becomes one `IpcError`. */
export async function unwrap<T>(pending: Promise<Result<T>>): Promise<T> {
	let result: Result<T>;
	try {
		result = await pending;
	} catch (cause) {
		throw new IpcError(internalError(cause));
	}
	if (result.status === 'ok') return result.data;
	throw new IpcError(isAppError(result.error) ? result.error : internalError(result.error));
}

export function isIpcError(error: unknown): error is IpcError {
	return error instanceof IpcError;
}

/** Per-field validation message, so a form can show it next to the input. */
export function fieldError(error: unknown, field: string): string | undefined {
	if (!isIpcError(error) || error.code !== 'VALIDATION') return undefined;
	const details = error.error.details;
	if (typeof details !== 'object' || details === null || Array.isArray(details)) {
		return undefined;
	}
	const record = details as Record<string, unknown>;
	return record.field === field && typeof record.reason === 'string' ? record.reason : undefined;
}
