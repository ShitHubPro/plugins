import { spawn } from 'node:child_process';
import { accessSync, constants } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { PACKAGE_NAME } from './releases.mjs';

const REGISTRY = 'https://registry.npmjs.org/';

export async function fetchLatest(signal) {
  const response = await fetch(`${REGISTRY}@shithubpro%2fmcp/latest`, {
    signal: AbortSignal.any([AbortSignal.timeout(15_000), ...(signal ? [signal] : [])]),
    headers: { accept: 'application/json' },
  });
  if (!response.ok) throw new Error(`MCP 版本检查失败：HTTP ${response.status}`);
  return response.json();
}

export function resolveNpm({ platform = process.platform, execPath = process.execPath, env = process.env } = {}) {
  const dir = path.dirname(execPath);
  if (platform === 'win32') {
    const searchPath = Object.entries(env).find(([key]) => key.toLowerCase() === 'path')?.[1] ?? '';
    for (const directory of [dir, ...searchPath.split(';').filter(Boolean)]) {
      const cli = path.join(directory, 'node_modules', 'npm', 'bin', 'npm-cli.js');
      try {
        accessSync(cli, constants.R_OK);
        return { command: execPath, args: [cli] };
      } catch { /* Try the next npm installation on PATH. */ }
    }
    throw new Error('未找到 npm-cli.js，请安装 npm 并将其目录加入 PATH');
  }
  const command = path.join(dir, 'npm');
  try { accessSync(command, constants.X_OK); return { command }; }
  catch { return { command: 'npm' }; }
}

export function runInstaller(command, args, { cwd, env, signal, timeoutMs = 4 * 60 * 1000 }) {
  signal?.throwIfAborted();
  return new Promise((resolve, reject) => {
    const grouped = process.platform !== 'win32';
    const child = spawn(command, args, { cwd, env, stdio: ['ignore', 'pipe', 'pipe'], detached: grouped, windowsHide: true });
    let output = '', failure, killTimer;
    const collect = chunk => { output = (output + chunk.toString()).slice(-4000); };
    child.stdout.on('data', collect);
    child.stderr.on('data', collect);
    const kill = signalName => {
      try {
        if (grouped && child.pid) process.kill(-child.pid, signalName);
        else child.kill(signalName);
      } catch { /* Already exited. */ }
    };
    const stop = reason => {
      if (failure) return;
      failure = reason;
      kill('SIGTERM');
      killTimer = setTimeout(() => kill('SIGKILL'), 1000);
      killTimer.unref();
    };
    const abort = () => stop(signal.reason);
    const timer = setTimeout(() => stop(new Error('MCP 下载超时，请检查网络后重试')), timeoutMs);
    const cleanup = () => {
      clearTimeout(timer); clearTimeout(killTimer);
      signal?.removeEventListener('abort', abort);
    };
    signal?.addEventListener('abort', abort, { once: true });
    child.once('error', error => { cleanup(); reject(error); });
    child.once('close', code => {
      cleanup();
      if (failure) reject(failure);
      else if (code !== 0) reject(new Error(`MCP 下载失败（${code}）：${output.trim()}`));
      else resolve();
    });
  });
}

// Installs one immutable MCP version with npm. The plugin directory and the
// user's npm prefix are not modified. Registry flags override a mirror in ~/.npmrc.
export function createNpmInstaller(packageManager = {}) {
  return async ({ directory, version, signal }) => {
    // Resolve npm only when installing, so cached startup does not depend on it.
    // Windows runs the CLI through Node to avoid shell parsing of paths with spaces.
    const env = { ...process.env, ...packageManager.env, npm_config_registry: REGISTRY, NPM_CONFIG_REGISTRY: REGISTRY, npm_config_offline: 'false' };
    const { command, args: prefix = [] } = packageManager.command ? packageManager : resolveNpm({ env });
    await writeFile(path.join(directory, 'package.json'), JSON.stringify({
      private: true, dependencies: { [PACKAGE_NAME]: version },
    }), { mode: 0o600 });
    await writeFile(path.join(directory, '.npmrc'), `registry=${REGISTRY}\n`, { mode: 0o600 });
    await runInstaller(command, [...prefix,
      'install', '--omit=dev', '--ignore-scripts', '--no-package-lock', '--no-fund', '--no-audit',
      '--engine-strict', '--offline=false', '--prefer-online', `--registry=${REGISTRY}`,
      ...(packageManager.cacheDir ? [`--cache=${packageManager.cacheDir}`] : []),
    ], {
      cwd: directory,
      env,
      signal,
    });
  };
}
