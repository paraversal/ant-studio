// kit:desktop@1.1.0 — library file, do not edit. Update with: kit update desktop
export type Platform = 'mac' | 'other';

export type Scope = 'global' | 'screen' | 'panel' | 'dialog';

export interface Chord {
	kind: 'chord';
	mod: boolean;
	ctrl: boolean;
	alt: boolean;
	shift: boolean;
	key: string;
}

export interface Sequence {
	kind: 'sequence';
	first: string;
	second: string;
}

export type ParsedShortcut = Chord | Sequence;

export interface KeyEventLike {
	key: string;
	metaKey: boolean;
	ctrlKey: boolean;
	altKey: boolean;
	shiftKey: boolean;
	repeat?: boolean;
	target?: EventTarget | null;
}

export type Binding = {
	spec: string;
	scope: Scope;
	run: () => void;
	label?: string;
};

const MODIFIER_TOKENS: Record<string, true> = {
	mod: true,
	meta: true,
	cmd: true,
	ctrl: true,
	control: true,
	alt: true,
	option: true,
	shift: true
};

const NAMED_KEYS: Record<string, true> = {
	escape: true,
	enter: true,
	tab: true,
	backspace: true,
	delete: true,
	arrowup: true,
	arrowdown: true,
	arrowleft: true,
	arrowright: true,
	space: true,
	'/': true,
	'?': true
};

const EDITABLE_TAGS: Record<string, true> = { input: true, textarea: true, select: true };

const KEY_LABELS: Record<string, { mac: string; other: string }> = {
	escape: { mac: 'Esc', other: 'Esc' },
	enter: { mac: '↵', other: 'Enter' },
	tab: { mac: '⇥', other: 'Tab' },
	backspace: { mac: '⌫', other: 'Backspace' },
	delete: { mac: '⌦', other: 'Delete' },
	arrowup: { mac: '↑', other: '↑' },
	arrowdown: { mac: '↓', other: '↓' },
	arrowleft: { mac: '←', other: '←' },
	arrowright: { mac: '→', other: '→' },
	space: { mac: 'Space', other: 'Space' }
};

export const SEQUENCE_TIMEOUT_MS = 1000;

function parseChord(spec: string): Chord | undefined {
	const parts = spec.toLowerCase().split('+');
	const key = parts.pop();
	if (!key || (key.length !== 1 && NAMED_KEYS[key] !== true)) return undefined;
	const chord: Chord = {
		kind: 'chord',
		mod: false,
		ctrl: false,
		alt: false,
		shift: false,
		key
	};
	for (const part of parts) {
		if (MODIFIER_TOKENS[part] !== true) return undefined;
		switch (part) {
			case 'mod':
			case 'meta':
			case 'cmd':
				chord.mod = true;
				break;
			case 'ctrl':
			case 'control':
				chord.ctrl = true;
				break;
			case 'alt':
			case 'option':
				chord.alt = true;
				break;
			case 'shift':
				chord.shift = true;
				break;
		}
	}
	return chord;
}

export function parseShortcut(spec: string): ParsedShortcut | undefined {
	const tokens = spec.trim().split(/\s+/).filter(Boolean);
	if (tokens.length === 1) return parseChord(tokens[0] ?? '');
	if (tokens.length !== 2) return undefined;
	const first = tokens[0]?.toLowerCase();
	const second = tokens[1]?.toLowerCase();
	if (!first || !second || first.length !== 1 || second.length !== 1) return undefined;
	return { kind: 'sequence', first, second };
}

export function canonicalShortcut(spec: string): string {
	const parsed = parseShortcut(spec);
	if (!parsed) return spec.trim().toLowerCase();
	if (parsed.kind === 'sequence') return `${parsed.first} ${parsed.second}`;
	const modifiers = [
		parsed.mod ? 'mod' : '',
		parsed.ctrl ? 'ctrl' : '',
		parsed.alt ? 'alt' : '',
		parsed.shift ? 'shift' : ''
	].filter(Boolean);
	return [...modifiers, parsed.key].join('+');
}

export function detectPlatform(): Platform {
	if (typeof navigator === 'undefined') return 'other';
	const nav = navigator as Navigator & { userAgentData?: { platform?: string } };
	const value = nav.userAgentData?.platform ?? nav.platform ?? nav.userAgent;
	return /mac|iphone|ipad|ipod/i.test(value) ? 'mac' : 'other';
}

export function isEditableTarget(target: EventTarget | null | undefined): boolean {
	if (!target || typeof target !== 'object') return false;
	const element = target as {
		tagName?: string;
		isContentEditable?: boolean;
		getAttribute?: (name: string) => string | null;
	};
	if (EDITABLE_TAGS[element.tagName?.toLowerCase() ?? ''] === true) return true;
	if (element.isContentEditable === true) return true;
	return element.getAttribute?.('contenteditable') === 'true';
}

function matchesChord(chord: Chord, event: KeyEventLike, platform: Platform): boolean {
	const key = event.key === ' ' ? 'space' : event.key.toLowerCase();
	if (key !== chord.key) return false;
	const mac = platform === 'mac';
	if (event.metaKey !== (mac && chord.mod)) return false;
	if (event.ctrlKey !== (chord.ctrl || (!mac && chord.mod))) return false;
	if (chord.alt !== event.altKey) return false;
	if (chord.shift !== event.shiftKey) {
		// On many layouts a digit or a sign is typed with shift (`/` on a German keyboard),
		// so shift counts only for letters and named keys there.
		return !chord.shift && !/^[a-z]$/.test(chord.key) && chord.key.length === 1;
	}
	return true;
}

/** The keys as a person reads them: `⌘⇧K`, `Ctrl+Shift+K`, `G then D`. */
export function formatShortcut(spec: string, platform: Platform): string {
	const parsed = parseShortcut(spec);
	if (!parsed) return spec;
	if (parsed.kind === 'sequence') {
		return `${parsed.first.toUpperCase()} then ${parsed.second.toUpperCase()}`;
	}
	const isMac = platform === 'mac';
	const parts: string[] = [];
	if (parsed.mod) parts.push(isMac ? '⌘' : 'Ctrl');
	if (parsed.ctrl && (!parsed.mod || !isMac)) parts.push(isMac ? '⌃' : 'Ctrl');
	if (parsed.alt) parts.push(isMac ? '⌥' : 'Alt');
	if (parsed.shift) parts.push(isMac ? '⇧' : 'Shift');
	parts.push(KEY_LABELS[parsed.key]?.[isMac ? 'mac' : 'other'] ?? parsed.key.toUpperCase());
	return isMac ? parts.join('') : parts.join('+');
}

export class ShortcutRegistry {
	readonly platform: Platform;
	private readonly bindings: Binding[] = [];
	private readonly now: () => number;
	private pending: { key: string; at: number } | null = null;

	constructor(options: { platform?: Platform; now?: () => number } = {}) {
		this.platform = options.platform ?? detectPlatform();
		this.now = options.now ?? (() => Date.now());
	}

	add(binding: Binding): void {
		const key = canonicalShortcut(binding.spec);
		if (
			this.bindings.some(
				(item) => item.scope === binding.scope && canonicalShortcut(item.spec) === key
			)
		) {
			throw new Error(`shortcut ${binding.spec} is already registered in ${binding.scope}`);
		}
		if (!parseShortcut(binding.spec)) throw new Error(`shortcut ${binding.spec} is not valid`);
		this.bindings.push(binding);
	}

	remove(spec: string, scope: Scope = 'global'): void {
		const key = canonicalShortcut(spec);
		const index = this.bindings.findIndex(
			(item) => item.scope === scope && canonicalShortcut(item.spec) === key
		);
		if (index >= 0) this.bindings.splice(index, 1);
	}

	/** Bindings in the active scope plus the global ones. Dialog replaces the page scopes. */
	private active(scope: Scope): Binding[] {
		if (scope === 'dialog')
			return this.bindings.filter((item) => item.scope === 'dialog' || item.scope === 'global');
		return this.bindings.filter((item) => item.scope === 'global' || item.scope === scope);
	}

	handle(event: KeyEventLike, scope: Scope = 'global'): boolean {
		const editable = isEditableTarget(event.target);
		const key = event.key.toLowerCase();
		const now = this.now();
		if (this.pending) {
			const pending = this.pending;
			this.pending = null;
			if (now - pending.at <= SEQUENCE_TIMEOUT_MS && !editable) {
				const match = this.active(scope).find((item) => {
					const parsed = parseShortcut(item.spec);
					return (
						parsed?.kind === 'sequence' && parsed.first === pending.key && parsed.second === key
					);
				});
				if (match) {
					match.run();
					return true;
				}
			}
		}
		for (const binding of this.active(scope)) {
			const parsed = parseShortcut(binding.spec);
			if (!parsed || parsed.kind !== 'chord') continue;
			if (editable && !parsed.mod) continue;
			if (matchesChord(parsed, event, this.platform)) {
				binding.run();
				return true;
			}
		}
		if (
			!editable &&
			!event.metaKey &&
			!event.ctrlKey &&
			!event.altKey &&
			this.active(scope).some((item) => parseShortcut(item.spec)?.kind === 'sequence')
		) {
			const prefix = this.active(scope).some((item) => {
				const parsed = parseShortcut(item.spec);
				return parsed?.kind === 'sequence' && parsed.first === key;
			});
			if (prefix) {
				this.pending = { key, at: now };
				return true;
			}
		}
		return false;
	}

	reset(): void {
		this.pending = null;
	}

	list(): { scope: Scope; rows: { keys: string; label: string }[] }[] {
		const scopes: Scope[] = ['global', 'screen', 'panel', 'dialog'];
		return scopes
			.map((scope) => ({
				scope,
				rows: this.bindings
					.filter((item) => item.scope === scope)
					.map((item) => ({
						keys: formatShortcut(item.spec, this.platform),
						label: item.label ?? item.spec
					}))
			}))
			.filter((group) => group.rows.length > 0);
	}
}
