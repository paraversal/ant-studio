// kit:themes@1.1.0 — library file, do not edit. Update with: kit update themes
import type { Theme } from './core.ts';

const ROLES = [
	'bg',
	'bg-inset',
	'surface',
	'surface-raised',
	'border',
	'selection',
	'fg',
	'fg-muted',
	'fg-subtle',
	'accent',
	'on-accent',
	'link',
	'info',
	'success',
	'warning',
	'error'
] as const;

/** Role names that become `--color-<role>`; a missing role is left to the app's tokens. */
export const themeRoles = ROLES;

/** Roles → the token contract; `field` is the theme's surface and the series are palette hues. */
export function themeTokens(theme: Theme): Record<string, string> {
	const tokens: Record<string, string> = {};
	for (const role of ROLES) {
		const colour = theme.roles[role];
		if (colour) tokens[`--color-${role}`] = colour;
	}
	if (theme.roles.surface) tokens['--color-field'] = theme.roles.surface;
	for (let index = 0; index < 8; index += 1) {
		const slot = `base0${(8 + index).toString(16).toUpperCase()}`;
		const colour = theme.palette[slot];
		if (colour) tokens[`--color-series-${index + 1}`] = colour;
	}
	return tokens;
}
