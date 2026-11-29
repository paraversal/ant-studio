import { detectPlatform, ShortcutRegistry } from '$kit/desktop/shortcuts.ts';

/** The app's shortcuts. A screen adds its own while it shows, and removes them after. */
export const shortcuts = new ShortcutRegistry({ platform: detectPlatform() });
