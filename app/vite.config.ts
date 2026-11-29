import path from 'node:path';
import { fileURLToPath } from 'node:url';
import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vitest/config';

const kit = fileURLToPath(new URL('./src/lib/kit', import.meta.url));
const components = fileURLToPath(new URL('./src/lib/components', import.meta.url));
const bridgePort = process.env.ANT_CENTER_BRIDGE_PORT ?? '5174';

export default defineConfig({
	plugins: [
		sveltekit({
			adapter: adapter({ fallback: 'index.html' }),
			compilerOptions: {
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			}
		})
	],
	resolve: { alias: { $kit: kit, $components: components } },
	clearScreen: false,
	server: {
		port: 5173,
		strictPort: true,
		proxy: {
			'/__bridge': {
				target: `http://127.0.0.1:${bridgePort}`,
				rewrite: (path) => path.replace(/^\/__bridge/, '')
			}
		}
	},
	test: {
		expect: { requireAssertions: true },
		passWithNoTests: true,
		projects: [
			{
				extends: true,
				test: {
					name: 'server',
					environment: 'node',
					include: ['src/**/*.{test,spec}.{js,ts}'],
					exclude: ['src/**/*.svelte.{test,spec}.{js,ts}']
				}
			},
			{
				extends: true,
				// Svelte's browser build; its server build can't mount a component.
				resolve: { conditions: ['browser'] },
				test: {
					name: 'client',
					environment: 'jsdom',
					include: ['src/**/*.svelte.{test,spec}.{js,ts}']
				}
			}
		]
	}
});
