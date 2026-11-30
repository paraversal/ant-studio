#!/usr/bin/env bun
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { seedDemoData } from './seed-demo.ts';

type Shot = {
	name: string;
	urlPath: string;
	appearance: 'light' | 'dark';
	waitForSelector: string;
	setup?: string;
};

const SHOTS: Shot[] = [
	{
		name: 'graph-dark-inspector',
		urlPath: '/p/helios-kernel?node=gate-iommu',
		appearance: 'dark',
		waitForSelector: '.panel-wrap',
		setup: `(() => {
			const zoomIn = document.querySelector('button[aria-label="Zoom in"]');
			for (let i = 0; i < 4; i++) zoomIn?.click();
		})()`
	}
];

function findChromium(): string {
	const envBin = process.env.CHROMIUM_BIN;
	if (envBin && existsSync(envBin)) return envBin;

	const macCandidates = [
		'/Applications/Chromium.app/Contents/MacOS/Chromium',
		'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
		'/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'
	];
	for (const candidate of macCandidates) {
		if (existsSync(candidate)) return candidate;
	}

	for (const name of ['chromium', 'chromium-browser', 'google-chrome', 'google-chrome-stable']) {
		const res = spawnSync('which', [name], { encoding: 'utf8' });
		const resolved = res.stdout.trim();
		if (res.status === 0 && resolved && existsSync(resolved)) return resolved;
	}

	throw new Error(
		'No Chromium/Chrome binary found. Install Chromium or set CHROMIUM_BIN=/path/to/chromium.'
	);
}

async function freePort(): Promise<number> {
	return new Promise((resolve, reject) => {
		const srv = net.createServer();
		srv.unref();
		srv.on('error', reject);
		srv.listen(0, '127.0.0.1', () => {
			const addr = srv.address();
			if (!addr || typeof addr === 'string') {
				srv.close();
				reject(new Error('failed to allocate free port'));
				return;
			}
			const { port } = addr;
			srv.close((err) => (err ? reject(err) : resolve(port)));
		});
	});
}

async function waitForHttp(url: string, timeoutMs = 30_000): Promise<void> {
	const deadline = Date.now() + timeoutMs;
	while (Date.now() < deadline) {
		try {
			const res = await fetch(url);
			if (res.ok || res.status < 500) return;
		} catch {
			// Server still starting.
		}
		await Bun.sleep(150);
	}
	throw new Error(`Timed out waiting for ${url}`);
}

class CdpClient {
	private ws: WebSocket;
	private nextId = 1;
	private pending = new Map<
		number,
		{ resolve: (value: unknown) => void; reject: (err: Error) => void }
	>();

	private constructor(ws: WebSocket) {
		this.ws = ws;
		ws.addEventListener('message', (event) => {
			const msg = JSON.parse(String(event.data)) as {
				id?: number;
				result?: unknown;
				error?: { message?: string };
			};
			if (msg.id === undefined) return;
			const entry = this.pending.get(msg.id);
			if (!entry) return;
			this.pending.delete(msg.id);
			if (msg.error) entry.reject(new Error(msg.error.message ?? 'CDP error'));
			else entry.resolve(msg.result);
		});
	}

	static async connect(wsUrl: string): Promise<CdpClient> {
		const ws = new WebSocket(wsUrl);
		await new Promise<void>((resolve, reject) => {
			ws.addEventListener('open', () => resolve(), { once: true });
			ws.addEventListener('error', () => reject(new Error(`CDP WebSocket error: ${wsUrl}`)), {
				once: true
			});
		});
		return new CdpClient(ws);
	}

	call<T = unknown>(method: string, params: Record<string, unknown> = {}): Promise<T> {
		const id = this.nextId++;
		return new Promise<T>((resolve, reject) => {
			this.pending.set(id, {
				resolve: resolve as (value: unknown) => void,
				reject
			});
			this.ws.send(JSON.stringify({ id, method, params }));
		});
	}

	async eval<T = unknown>(expression: string): Promise<T> {
		const result = await this.call<{
			result?: { value?: T };
			exceptionDetails?: { text?: string };
		}>('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
		if (result.exceptionDetails) {
			throw new Error(`Page eval failed: ${result.exceptionDetails.text ?? 'unknown error'}`);
		}
		return result.result?.value as T;
	}

	close(): void {
		this.ws.close();
	}
}

async function setSettings(bridgePort: number, appearance: 'light' | 'dark'): Promise<void> {
	const res = await fetch(`http://127.0.0.1:${bridgePort}/invoke`, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json', 'X-Kit-Bridge': '1' },
		body: JSON.stringify({
			cmd: 'settings_set',
			args: {
				settings: {
					appearance,
					reducedMotion: 'on',
					theme: 'built-in'
				}
			}
		})
	});
	if (!res.ok) {
		throw new Error(`settings_set failed (${res.status}): ${await res.text()}`);
	}
}

async function main(): Promise<void> {
	const noBuild = process.argv.includes('--no-build');
	const repoRoot = path.resolve(import.meta.dir, '..');
	const outDir = path.join(repoRoot, 'docs/screenshots');
	mkdirSync(outDir, { recursive: true });

	const chromiumBin = findChromium();
	if (!noBuild) {
		console.log('Building ant CLI and dev bridge...');
		execFileSync('cargo', ['build', '-p', 'ant-center-cli', '-p', 'ant-center-bridge'], {
			cwd: repoRoot,
			stdio: 'inherit'
		});
	}

	const tmpRoot = mkdtempSync(path.join(os.tmpdir(), 'ant-screenshots-'));
	const dataDir = path.join(tmpRoot, 'data');
	const xdgConfig = path.join(tmpRoot, 'xdg-config');
	const xdgState = path.join(tmpRoot, 'xdg-state');
	const themesDir = path.join(tmpRoot, 'themes');
	const chromeProfile = path.join(tmpRoot, 'chrome-profile');
	mkdirSync(xdgConfig, { recursive: true });
	mkdirSync(xdgState, { recursive: true });
	mkdirSync(themesDir, { recursive: true });
	mkdirSync(chromeProfile, { recursive: true });

	console.log('Seeding large invented projects...');
	seedDemoData(repoRoot, dataDir);

	const bridgePort = await freePort();
	const vitePort = await freePort();
	const cdpPort = await freePort();

	const bridgeBin = path.join(repoRoot, 'target/debug/ant-center-bridge');
	const sharedEnv = {
		...process.env,
		ANT_CENTER_DATA_DIR: dataDir,
		ANT_CENTER_BRIDGE_PORT: String(bridgePort),
		XDG_CONFIG_HOME: xdgConfig,
		XDG_STATE_HOME: xdgState,
		THEMES_DIR: themesDir,
		THEMES_STATE_DIR: path.join(tmpRoot, 'themes-state')
	};

	const bridge = spawn(bridgeBin, [], { cwd: repoRoot, env: sharedEnv, stdio: 'pipe' });
	const vite = spawn(
		'bun',
		[
			'run',
			'--cwd',
			'app',
			'dev',
			'--host',
			'127.0.0.1',
			'--port',
			String(vitePort),
			'--strictPort'
		],
		{ cwd: repoRoot, env: sharedEnv, stdio: 'pipe' }
	);
	let browser: ReturnType<typeof spawn> | undefined;
	let cdp: CdpClient | undefined;

	try {
		await Promise.all([
			waitForHttp(`http://127.0.0.1:${bridgePort}/events`),
			waitForHttp(`http://127.0.0.1:${vitePort}/`)
		]);

		browser = spawn(
			chromiumBin,
			[
				'--headless=new',
				`--remote-debugging-port=${cdpPort}`,
				`--user-data-dir=${chromeProfile}`,
				'--no-first-run',
				'--no-default-browser-check',
				'--disable-gpu',
				'--no-sandbox',
				'--window-size=1440,900',
				'about:blank'
			],
			{ stdio: 'pipe' }
		);

		await waitForHttp(`http://127.0.0.1:${cdpPort}/json/list`);
		const targets = (await fetch(`http://127.0.0.1:${cdpPort}/json/list`).then((r) =>
			r.json()
		)) as Array<{ type: string; webSocketDebuggerUrl?: string }>;
		const pageTarget = targets.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
		if (!pageTarget?.webSocketDebuggerUrl) {
			throw new Error('Could not find Chromium CDP page target');
		}

		cdp = await CdpClient.connect(pageTarget.webSocketDebuggerUrl);
		await cdp.call('Page.enable');
		await cdp.call('Runtime.enable');
		await cdp.call('Emulation.setDeviceMetricsOverride', {
			width: 1440,
			height: 900,
			deviceScaleFactor: 2,
			mobile: false
		});

		for (const shot of SHOTS) {
			await setSettings(bridgePort, shot.appearance);
			await cdp.call('Emulation.setEmulatedMedia', {
				features: [{ name: 'prefers-color-scheme', value: shot.appearance }]
			});
			const targetUrl = `http://127.0.0.1:${vitePort}${shot.urlPath}`;
			await cdp.call('Page.navigate', { url: targetUrl });

			const deadline = Date.now() + 20_000;
			let ready = false;
			while (Date.now() < deadline) {
				ready = await cdp.eval<boolean>(
					`(() => {
						if (document.readyState !== 'complete') return false;
						if (document.querySelector('.skeleton')) return false;
						return Boolean(document.querySelector(${JSON.stringify(shot.waitForSelector)}));
					})()`
				);
				if (ready) break;
				await Bun.sleep(150);
			}
			if (!ready) {
				throw new Error(`Timed out waiting for ${shot.waitForSelector} on ${shot.urlPath}`);
			}

			await cdp.eval(
				`document.fonts.ready.then(() => {
					document.documentElement.dataset.os = 'mac';
					document.documentElement.dataset.appearance = ${JSON.stringify(shot.appearance)};
				})`
			);
			if (shot.setup) await cdp.eval(shot.setup);
			await Bun.sleep(450);

			const { data } = await cdp.call<{ data: string }>('Page.captureScreenshot', {
				format: 'png'
			});
			const filePath = path.join(outDir, `${shot.name}.png`);
			writeFileSync(filePath, Buffer.from(data, 'base64'));
			console.log(`captured ${path.relative(repoRoot, filePath)}`);
		}
	} finally {
		cdp?.close();
		browser?.kill('SIGTERM');
		vite.kill('SIGTERM');
		bridge.kill('SIGTERM');
		rmSync(tmpRoot, { recursive: true, force: true });
	}
}

await main();
