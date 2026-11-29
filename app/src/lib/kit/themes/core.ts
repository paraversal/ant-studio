// kit:themes@1.1.0 — library file, do not edit. Update with: kit update themes
export type Appearance = 'dark' | 'light';
export type ThemeVariant = Appearance;

export type ThemeSelection = Partial<Record<Appearance, string | null>>;

export type Theme = {
	id: string;
	name: string;
	variant: ThemeVariant;
	palette: Record<string, string>;
	roles: Record<string, string>;
};

export type ThemeIndex = {
	themes: Theme[];
	current: ThemeSelection;
	defaults: ThemeSelection;
};

export type Scheme = {
	name?: string;
	variant?: unknown;
	palette?: unknown;
	roles?: unknown;
};

const HEX = /^#[0-9a-fA-F]{6}$/;

function isHex(value: unknown): value is string {
	return typeof value === 'string' && HEX.test(value);
}

function isObject(value: unknown): value is object {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function stringMap(value: unknown): Record<string, string> {
	if (!isObject(value)) return {};
	const result: Record<string, string> = {};
	for (const [key, item] of Object.entries(value)) {
		if (typeof item === 'string') result[key] = item;
	}
	return result;
}

/** Parse one scheme file. Bad variants or palettes are not themes; bad entries are ignored. */
export function parseScheme(
	id: string,
	value: unknown,
	defaults: Record<string, string> = {}
): Theme | null {
	if (!value || typeof value !== 'object') return null;
	const scheme = value as Scheme;
	if (scheme.variant !== 'dark' && scheme.variant !== 'light') return null;
	if (!isObject(scheme.palette)) return null;
	const palette: Record<string, string> = {};
	for (const [slot, colour] of Object.entries(stringMap(scheme.palette))) {
		if (isHex(colour)) palette[slot] = colour.toLowerCase();
	}
	const mapping = { ...defaults, ...stringMap(scheme.roles) };
	const roles: Record<string, string> = {};
	for (const [role, reference] of Object.entries(mapping)) {
		const colour = reference.startsWith('#')
			? isHex(reference)
				? reference.toLowerCase()
				: undefined
			: palette[reference];
		if (colour) roles[role] = colour;
	}
	const name = typeof scheme.name === 'string' && scheme.name.trim() ? scheme.name : id;
	return { id, name, variant: scheme.variant, palette, roles };
}

/** Build an index from the five files' parsed JSON. Unknown keys and broken schemes are ignored. */
export function buildIndex(input: {
	roles?: unknown;
	defaults?: unknown;
	current?: unknown;
	schemes: Record<string, unknown>;
}): ThemeIndex {
	const defaults = stringMap(input.roles);
	const themes = Object.keys(input.schemes)
		.sort()
		.map((id) => parseScheme(id, input.schemes[id], defaults))
		.filter((theme): theme is Theme => theme !== null);
	return {
		themes,
		current: selection(input.current),
		defaults: selection(input.defaults)
	};
}

/** The ids in `current.json` or `defaults.json`; a bad key doesn't take the other with it. */
export function selection(value: unknown): ThemeSelection {
	const record = stringMap(value);
	const result: ThemeSelection = {};
	if (typeof record.dark === 'string') result.dark = record.dark;
	if (typeof record.light === 'string') result.light = record.light;
	return result;
}

/** The saved id is kept here so both readers can test the choice without colours. */
export function chooseId(
	index: ThemeIndex,
	saved: string | null | undefined,
	appearance: Appearance
): string | null {
	const ids = new Set(index.themes.map((theme) => theme.id));
	if (saved && saved !== 'system' && ids.has(saved)) return saved;
	if (saved === 'system' || !saved || !ids.has(saved)) {
		const fromCurrent = index.current[appearance];
		if (fromCurrent && ids.has(fromCurrent)) return fromCurrent;
		const fromDefaults = index.defaults[appearance];
		if (fromDefaults && ids.has(fromDefaults)) return fromDefaults;
	}
	return index.themes[0]?.id ?? null;
}

/** The spec's order; `fallback` is the app's own theme when the index has no usable one. */
export function choose(
	index: ThemeIndex,
	saved: string | null | undefined,
	appearance: Appearance,
	fallback: Theme | null = null
): Theme | null {
	const id = chooseId(index, saved, appearance);
	return id ? (index.themes.find((theme) => theme.id === id) ?? fallback) : fallback;
}
