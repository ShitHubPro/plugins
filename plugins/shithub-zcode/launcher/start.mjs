import { spawn } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { once } from 'node:events';
import { CHECK_INTERVAL_MS, createReleaseStore } from './releases.mjs';
import { createNpmInstaller, fetchLatest } from './install.mjs';

export const PROBE_MS = 3_000;
export const PROVE_AFTER_MS = 10_000;

export function assertSupportedNode(version = process.versions.node) {
  const major = Number(version.split('.')[0]);
  if (!Number.isInteger(major) || major < 20) throw new Error('ShitHub 需要 Node.js 20 或更高版本');
}

export function runtimeRoot(env = process.env) {
  const base = env.SHITHUB_CODEX_RUNTIME_DIR || path.join(os.homedir(), '.shithub', 'codex', 'runtime');
  return path.join(base, `${process.platform}-${process.arch}-node${process.versions.node.split('.')[0]}`);
}

export function spawnRelease(release, env = process.env) {
  return spawn(process.execPath, [release.entry], {
    stdio: ['pipe', 'pipe', 'inherit'],
    env,
    windowsHide: true,
  });
}

function childExit(child) {
  if (child.exitCode !== null || child.signalCode !== null) return Promise.resolve([child.exitCode, child.signalCode]);
  return once(child, 'exit');
}

// Attach exit listeners before the first await. A later ready() call decides
// whether an already-running process is kept or an early crash can fall back.
function watchChild(child, signal) {
  let settled = false;
  let timer;
  let done = () => {};
  const result = new Promise(resolve => {
    const onExit = (code, sig) => done({ type: 'exit', code, sig });
    const onError = error => done({ type: 'error', error });
    const onAbort = () => done({ type: 'aborted' });
    const disarm = () => {
      clearTimeout(timer);
      child.off('exit', onExit);
      child.off('error', onError);
      signal?.removeEventListener('abort', onAbort);
    };
    done = value => {
      if (settled) return;
      settled = true;
      disarm();
      resolve(value);
    };
    child.on('exit', onExit);
    child.on('error', onError);
    signal?.addEventListener('abort', onAbort, { once: true });
    if (child.exitCode !== null || child.signalCode !== null) onExit(child.exitCode, child.signalCode);
  });
  return {
    result,
    ready(waitMs) {
      if (settled) return;
      if (waitMs <= 0) done({ type: 'ready' });
      else timer = setTimeout(() => done({ type: 'ready' }), waitMs);
    },
  };
}

async function openRelease(releases, { spawnChild, probeMs, signal, isProven }) {
  const failed = [];
  for (let index = 0; index < releases.length; index += 1) {
    signal?.throwIfAborted();
    const release = releases[index];
    const child = spawnChild(release);
    const watch = watchChild(child, signal);
    const hasFallback = index < releases.length - 1;
    let early;
    try {
      const waitMs = hasFallback && !(await isProven(release.version)) ? probeMs : 0;
      watch.ready(waitMs);
      early = await watch.result;
      signal?.throwIfAborted();
    }
    catch (error) {
      if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
      throw error;
    }
    const crashed = early.type !== 'ready' || child.exitCode !== null || child.signalCode !== null;
    if (crashed && hasFallback) {
      const reason = early.type === 'error'
        ? early.error.message
        : (early.sig || child.signalCode ? `信号 ${early.sig ?? child.signalCode}` : `退出码 ${early.code ?? child.exitCode}`);
      failed.push({ version: release.version, reason });
      if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
      child.stdin?.destroy();
      child.stdout?.destroy();
      continue;
    }
    return { child, release, failed };
  }
  throw new Error(`MCP 启动失败：${failed.at(-1)?.reason ?? '没有可用版本'}`);
}

// Codex owns the stdio session. This process starts a cached MCP immediately,
// then downloads npm latest in the background for the next Codex process.
export async function runLauncher({
  store,
  createFallbackStore,
  env = process.env,
  stdin = process.stdin,
  stdout = process.stdout,
  spawnChild = release => spawnRelease(release, env),
  probeMs = PROBE_MS,
  proveAfterMs = PROVE_AFTER_MS,
  updateIntervalMs = CHECK_INTERVAL_MS,
  forwardSignals = false,
} = {}) {
  const lifetime = new AbortController();
  let child, release, failed;
  let stopping = false;
  const onStop = () => {
    stopping = true;
    lifetime.abort(new Error('ShitHub MCP 已关闭'));
    if (child && child.exitCode === null && child.signalCode === null) child.kill('SIGTERM');
  };
  // Cancellation must also reach npm during the first install and the probe.
  if (forwardSignals) {
    process.on('SIGTERM', onStop);
    process.on('SIGINT', onStop);
  }
  try {
    const loadReleases = async () => {
      let releases = await store.candidates();
      if (!releases.length) {
        await store.update({ signal: lifetime.signal, wait: true, force: true });
        releases = await store.candidates();
      }
      return releases;
    };
    let releases;
    try {
      releases = await loadReleases();
    } catch (error) {
      if (lifetime.signal.aborted || env.SHITHUB_CODEX_RUNTIME_DIR || !createFallbackStore
        || (error.code !== 'EACCES' && error.code !== 'EPERM')) throw error;
      store = createFallbackStore();
      await store.log('默认运行时目录不可访问，使用临时运行时目录');
      releases = await loadReleases();
    }
    if (!releases.length) throw new Error('本机暂无可用 MCP，请联网后重试');
    ({ child, release, failed } = await openRelease(releases, {
      spawnChild, probeMs, signal: lifetime.signal, isProven: version => store.isProven(version),
    }));
  } catch (error) {
    lifetime.abort(error);
    if (forwardSignals) {
      process.off('SIGTERM', onStop);
      process.off('SIGINT', onStop);
    }
    throw error;
  }
  const exited = childExit(child);
  let background;
  const updateInBackground = () => {
    if (stopping || lifetime.signal.aborted || background) return;
    background = store.update({ signal: lifetime.signal }).catch(async error => {
      if (stopping || lifetime.signal.aborted) return;
      await store.log(`后台更新失败：${error.message}`);
    }).finally(() => { background = undefined; });
  };
  if (child.exitCode === null && child.signalCode === null) {
    stdin.pipe(child.stdin);
    child.stdout.pipe(stdout);
    child.stdin.on('error', () => {});
    child.stdout.on('error', () => {});
  }
  for (const item of failed) {
    await store.log(`MCP ${item.version} 本次启动失败，继续使用 ${release.version}：${item.reason}`);
  }
  await store.log(`启动本地 MCP ${release.version}`);
  const alive = child.exitCode === null && child.signalCode === null;
  const proveTimer = alive && proveAfterMs >= 0
    ? setTimeout(() => {
      void store.prove(release.version).catch(error => store.log(`稳定版本记录失败：${error.message}`));
    }, proveAfterMs)
    : undefined;
  proveTimer?.unref?.();
  let updateTimer;
  if (alive) {
    updateInBackground();
    updateTimer = setInterval(updateInBackground, updateIntervalMs);
    updateTimer.unref?.();
  }
  const done = exited.then(async ([code, signal]) => {
    stopping = true;
    clearInterval(updateTimer);
    clearTimeout(proveTimer);
    lifetime.abort(new Error('ShitHub MCP 已关闭'));
    if (forwardSignals) {
      process.off('SIGTERM', onStop);
      process.off('SIGINT', onStop);
    }
    await background;
    return { code: code ?? (signal ? 1 : 0), signal };
  });
  return { child, release, done };
}

async function main() {
  try {
    assertSupportedNode();
    const env = process.env;
    const store = createReleaseStore({ root: runtimeRoot(env), fetchLatest, install: createNpmInstaller() });
    const createFallbackStore = () => {
      const root = runtimeRoot({ SHITHUB_CODEX_RUNTIME_DIR: path.join(os.tmpdir(), 'shithub', 'codex', 'runtime') });
      return createReleaseStore({ root, fetchLatest, install: createNpmInstaller({ cacheDir: path.join(root, 'npm-cache') }) });
    };
    const { done } = await runLauncher({ store, createFallbackStore, env, forwardSignals: true });
    const { code } = await done;
    process.exit(code);
  } catch (error) {
    console.error(`[shithub] ${error.message}`);
    process.exit(1);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
