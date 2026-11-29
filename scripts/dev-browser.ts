#!/usr/bin/env bun
import { spawn } from 'node:child_process';

const env = {
	...process.env,
	ANT_CENTER_DATA_DIR: process.env.ANT_CENTER_DATA_DIR ?? '.dev-data',
	ANT_CENTER_BRIDGE_PORT: process.env.ANT_CENTER_BRIDGE_PORT ?? '5174'
};

const bridge = spawn('cargo', ['run', '-p', 'ant-center-bridge'], {
	cwd: process.cwd(),
	env,
	stdio: 'inherit'
});
const web = spawn('bun', ['run', '--cwd', 'app', 'dev'], {
	cwd: process.cwd(),
	env,
	stdio: 'inherit'
});

const stop = (): void => {
	bridge.kill();
	web.kill();
};
process.on('SIGINT', () => {
	stop();
	process.exit(0);
});
process.on('SIGTERM', () => {
	stop();
	process.exit(0);
});
bridge.on('exit', (code) => {
	if (code && code !== 0) console.error(`bridge exited with ${code}`);
});
web.on('exit', (code) => {
	if (code && code !== 0) console.error(`vite exited with ${code}`);
});
console.log('dev browser: http://localhost:5173 (bridge :5174)');
