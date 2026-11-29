// kit:themes@1.1.0 — library file, do not edit. Update with: kit update themes
import {
	existsSync,
	mkdirSync,
	readFileSync,
	readdirSync,
	realpathSync,
	renameSync,
	watch,
	writeFileSync,
	type FSWatcher
} from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import type { ThemeIndex, ThemeSelection } from './core.ts';
import { buildIndex } from './core.ts';

export type ThemeDirs = { themes: string; state: string };

function envDir(name: string, fallback: string): string {
	const value = process.env[name];
	return value && value.length > 0 ? value : fallback;
}

export function themesDir(): string {
	return envDir(
		'THEMES_DIR',
		join(envDir('XDG_CONFIG_HOME', join(homedir(), '.config')), 'themes')
	);
}

export function stateDir(): string {
	return envDir(
		'THEMES_STATE_DIR',
		join(envDir('XDG_STATE_HOME', join(homedir(), '.local', 'state')), 'themes')
	);
}

export function dirsFromEnv(): ThemeDirs {
	return { themes: themesDir(), state: stateDir() };
}

function json(path: string): unknown {
	try {
		return JSON.parse(readFileSync(path, 'utf8'));
	} catch {
		return undefined;
	}
}

export function listThemes(dirs: ThemeDirs = dirsFromEnv()): string[] {
	try {
		return readdirSync(join(dirs.themes, 'schemes'))
			.filter((name) => name.endsWith('.json'))
			.map((name) => name.slice(0, -'.json'.length))
			.sort();
	} catch {
		return [];
	}
}

/**
 * Read the whole index; never throws. A missing file is left out. A damaged one is left out
 * too, or, given the `last` index, keeps what it had there: a half-written save must not
 * take a theme away from an app that is showing it.
 */
export function loadIndex(dirs: ThemeDirs = dirsFromEnv(), last?: ThemeIndex): ThemeIndex {
	const files = {
		roles: join(dirs.themes, 'roles.json'),
		defaults: join(dirs.themes, 'defaults.json'),
		current: join(dirs.state, 'current.json')
	};
	const schemes: Record<string, unknown> = {};
	const damaged = new Set<string>();
	for (const id of listThemes(dirs)) {
		const path = join(dirs.themes, 'schemes', `${id}.json`);
		const value = json(path);
		if (value !== undefined) schemes[id] = value;
		else if (existsSync(path)) damaged.add(id);
	}
	const roles = json(files.roles);
	const defaults = json(files.defaults);
	const current = json(files.current);
	const index = buildIndex({ roles, defaults, current, schemes });
	if (!last) return index;
	if (defaults === undefined && existsSync(files.defaults)) index.defaults = last.defaults;
	if (current === undefined && existsSync(files.current)) index.current = last.current;
	if (roles === undefined && existsSync(files.roles)) index.themes = last.themes;
	else {
		const kept = last.themes.filter((theme) => damaged.has(theme.id));
		index.themes = [...index.themes, ...kept].sort((a, b) => (a.id < b.id ? -1 : 1));
	}
	return index;
}

/** Merge a selection into `current.json` with a temp file and a rename. */
export function writeGlobalTheme(selection: ThemeSelection, dirs: ThemeDirs = dirsFromEnv()): void {
	mkdirSync(dirs.state, { recursive: true });
	const target = join(dirs.state, 'current.json');
	const current = json(target);
	const merged =
		current && typeof current === 'object' ? { ...current, ...selection } : { ...selection };
	const temporary = `${target}.${process.pid}.tmp`;
	writeFileSync(temporary, `${JSON.stringify(merged, null, 2)}\n`);
	renameSync(temporary, target);
}

/**
 * Watch the files that can change the resolved theme. The real path of every file is
 * watched too, so an edit in a dotfiles checkout behind a symlink is seen. Saves are
 * debounced; the callback runs once after the last event.
 */
export function watchThemes(onChange: () => void, dirs: ThemeDirs = dirsFromEnv()): () => void {
	try {
		mkdirSync(dirs.state, { recursive: true });
	} catch {
		// A read-only state directory only means we cannot see its writes.
	}
	let timer: ReturnType<typeof setTimeout> | undefined;
	let watchers: FSWatcher[] = [];
	let stopped = false;

	const paths = (): string[] => {
		const files = [
			join(dirs.themes, 'roles.json'),
			join(dirs.themes, 'defaults.json'),
			join(dirs.state, 'current.json'),
			...listThemes(dirs).map((id) => join(dirs.themes, 'schemes', `${id}.json`))
		];
		const all = new Set<string>([dirs.themes, join(dirs.themes, 'schemes'), dirs.state]);
		for (const file of files) {
			try {
				all.add(dirname(realpathSync(file)));
			} catch {
				// A dangling symlink or a missing file has nothing real to watch.
			}
		}
		return [...all];
	};

	const start = (): void => {
		for (const watcher of watchers) watcher.close();
		watchers = [];
		for (const path of paths()) {
			try {
				watchers.push(watch(path, () => fire()));
			} catch {
				// Missing directories are fine; a later change recreates the watchers.
			}
		}
	};

	const fire = (): void => {
		clearTimeout(timer);
		timer = setTimeout(() => {
			if (stopped) return;
			onChange();
			start();
		}, 100);
	};

	start();
	return () => {
		stopped = true;
		clearTimeout(timer);
		for (const watcher of watchers) watcher.close();
		watchers = [];
	};
}
