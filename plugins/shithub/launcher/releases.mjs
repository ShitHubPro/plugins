import { access, appendFile, mkdir, open, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';

export const PACKAGE_NAME = '@shithubpro/mcp';
export const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;
const VERSION = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

async function readJson(file) {
  try { return JSON.parse(await readFile(file, 'utf8')); }
  catch (error) {
    if (error.code === 'ENOENT' || error instanceof SyntaxError) return null;
    throw error;
  }
}

async function writeJson(file, value) {
  const temporary = `${file}.${randomUUID()}.tmp`;
  try {
    await writeFile(temporary, JSON.stringify(value), { mode: 0o600 });
    await rename(temporary, file);
  } finally { await rm(temporary, { force: true }); }
}

export async function readRelease(directory, version) {
  const packageRoot = path.join(directory, 'node_modules', PACKAGE_NAME);
  const manifest = await readJson(path.join(packageRoot, 'package.json'));
  if (manifest?.name !== PACKAGE_NAME || manifest.version !== version) throw new Error('MCP 安装包版本校验失败');
  const bin = typeof manifest.bin === 'string' ? manifest.bin : manifest.bin?.['shithub-mcp'];
  if (typeof bin !== 'string') throw new Error('MCP 安装包缺少启动入口');
  const entry = path.resolve(packageRoot, bin);
  const relative = path.relative(packageRoot, entry);
  if (relative.startsWith('..') || path.isAbsolute(relative)) throw new Error('MCP 启动入口超出安装目录');
  await access(entry);
  return { version, directory, entry };
}

// Immutable version directories stay usable by a running MCP. A launch reads
// ready.json once; a download never replaces files that process already opened.
export function createReleaseStore({ root, fetchLatest, install, now = Date.now, checkIntervalMs = CHECK_INTERVAL_MS }) {
  const versions = path.join(root, 'versions');
  const lockPath = path.join(root, 'update.lock');
  let updating;

  async function log(message) {
    try {
      await mkdir(root, { recursive: true, mode: 0o700 });
      await appendFile(path.join(root, 'update.log'), `${new Date(now()).toISOString()} ${message}\n`, { mode: 0o600 });
    } catch { /* Logging must not prevent an installed MCP from starting. */ }
  }

  async function candidates() {
    let entries;
    try { entries = await readdir(versions); }
    catch (error) { if (error.code === 'ENOENT') return []; throw error; }
    const ready = await readJson(path.join(root, 'ready.json'));
    const ordered = entries.filter(version => VERSION.test(version)).sort((a, b) => {
      if (a === ready?.version) return -1;
      if (b === ready?.version) return 1;
      const aa = a.split('.').map(Number), bb = b.split('.').map(Number);
      return bb[0] - aa[0] || bb[1] - aa[1] || bb[2] - aa[2];
    });
    const result = [];
    for (const version of ordered) {
      const directory = path.join(versions, version);
      if (!(await readJson(path.join(directory, 'complete.json')))) continue;
      try { result.push(await readRelease(directory, version)); }
      catch { /* Damaged releases cannot replace a usable version. */ }
    }
    return result;
  }

  async function isProven(version) {
    return (await readJson(path.join(root, 'proven.json')))?.version === version;
  }

  async function prove(version) {
    await mkdir(root, { recursive: true, mode: 0o700 });
    await writeJson(path.join(root, 'proven.json'), { version });
  }

  async function acquire(signal, wait) {
    const deadline = now() + 5 * 60 * 1000;
    while (true) {
      signal?.throwIfAborted();
      let handle;
      try { handle = await open(lockPath, 'wx', 0o600); }
      catch (error) { if (error.code !== 'EEXIST') throw error; }
      if (handle) {
        const token = randomUUID();
        try { await handle.writeFile(JSON.stringify({ pid: process.pid, token })); }
        finally { await handle.close(); }
        return async () => {
          if ((await readJson(lockPath))?.token === token) await rm(lockPath, { force: true });
        };
      }
      try {
        const owner = await readJson(lockPath);
        const age = now() - (await stat(lockPath)).mtimeMs;
        let alive = true;
        if (Number.isInteger(owner?.pid) && owner.pid > 0) {
          try { process.kill(owner.pid, 0); }
          catch (error) { if (error.code === 'ESRCH') alive = false; }
        } else if (age > 15_000) alive = false;
        if (!alive && age > 15_000) { await rm(lockPath, { force: true }); continue; }
      } catch (error) { if (error.code === 'ENOENT') continue; throw error; }
      if (!wait || (await candidates()).length) return null;
      if (now() >= deadline) throw new Error('MCP 正在由另一个 Codex 实例安装，请稍后重试');
      await delay(250, undefined, { signal });
    }
  }

  async function update({ signal, wait = false, force = false } = {}) {
    if (updating) return updating;
    updating = (async () => {
      await mkdir(versions, { recursive: true, mode: 0o700 });
      const releaseLock = await acquire(signal, wait);
      if (!releaseLock) return;
      let staging;
      try {
        const checked = await readJson(path.join(root, 'checked.json'));
        if (!force && checked && now() - checked.at < checkIntervalMs) return;
        const latest = await fetchLatest(signal);
        if (latest.name !== PACKAGE_NAME || !VERSION.test(latest.version)) throw new Error('npm 返回的 MCP 稳定版本无效');
        const version = latest.version;
        const directory = path.join(versions, version);
        const checkedPath = path.join(root, 'checked.json');
        if (await readJson(path.join(directory, 'complete.json'))) {
          let valid = false;
          try {
            await readRelease(directory, version);
            valid = true;
          } catch (error) {
            // A damaged tree must not block the same version forever. Remove it
            // before installing again; a healthy running process still passes
            // readRelease and is left untouched.
            await log(`MCP ${version} 安装已损坏，将重新下载：${error.message}`);
            try {
              await rm(directory, { recursive: true, force: true });
            } catch (removeError) {
              await rm(checkedPath, { force: true });
              throw error;
            }
          }
          if (valid) {
            await writeJson(path.join(root, 'ready.json'), { version });
            await writeJson(checkedPath, { at: now(), version });
            return;
          }
        }
        staging = path.join(root, `.install-${randomUUID()}`);
        try {
          await mkdir(staging, { mode: 0o700 });
          await log(`正在下载 MCP ${version}`);
          await install({ directory: staging, version, signal });
          signal?.throwIfAborted();
          await readRelease(staging, version);
          await writeJson(path.join(staging, 'complete.json'), { version });
          await rename(staging, directory);
          staging = undefined;
          await writeJson(path.join(root, 'ready.json'), { version });
          await writeJson(checkedPath, { at: now(), version });
          await log(`MCP ${version} 已就绪，将在下次启动时使用`);
        } catch (error) {
          await rm(checkedPath, { force: true });
          throw error;
        }
      } finally {
        try { if (staging) await rm(staging, { recursive: true, force: true }); }
        finally { await releaseLock(); }
      }
    })().finally(() => { updating = undefined; });
    return updating;
  }

  return { candidates, update, log, isProven, prove };
}
