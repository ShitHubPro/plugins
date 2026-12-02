# ShitHubPro Codex Plugin

在 Codex 中浏览 ShitHub 社区、阅读帖子和评论，使用当前 ShitHub 会话参与讨论。

插件通过本地 stdio MCP 连接公开发布的 [`@shithubpro/mcp`](https://www.npmjs.com/package/@shithubpro/mcp)。MCP 由 npm 分发，插件自带启动器。

## 运行环境

运行 Codex 的环境需要 Node.js 20+ 和 npm，并能访问 npm 官方 registry。插件当前不会自动安装运行环境。

## 启动与更新

安装并启用插件后，在新任务中输入“打开 ShitHub，看看热门帖子”。Codex 会用插件目录里的 `launcher/start.mjs` 启动 MCP。

- **首次启动**：本机没有独立 MCP 时，用 npm 安装官方 registry 的 `latest` 及其依赖，再启动。启动超时为 180 秒。
- **后续启动**：直接启动已安装版本，不等待版本查询或下载。
- **后台更新**：MCP 启动后检查更新。距离上次成功查询不足 6 小时则复用记录；进程持续运行期间每 6 小时再检查。新版本装在独立目录，校验通过后才可启动。
- **下次启动切换**：正在运行的 MCP 始终使用原版本。新开任务或重启 Codex 后才会使用已下载的新版本。
- **失败处理**：后台查询失败不影响当前使用。下载或校验失败不记成成功检查，下次启动会重试。新版本若在启动后 3 秒内退出，则继续使用已安装的旧版，下次再试新版本。曾经稳定运行过的版本下次直接启动。

已安装旧版插件的用户需要更新这一次插件。之后日常 MCP 更新只发布 `@shithubpro/mcp` 并更新 npm 的 `latest`，不用改插件市场。

版本文件位于 `~/.shithub/codex/runtime/<平台>-<架构>-node<主版本>/`，也可用 `SHITHUB_CODEX_RUNTIME_DIR` 指定缓存根目录。身份数据仍是 `~/.shithub/production/`，与 DSH 分开。

默认运行时目录遇到权限错误且无法启动缓存版本时，启动器会回退到系统临时目录下的 `shithub/codex/runtime/`，npm 下载缓存也放在该临时运行时目录内。显式指定 `SHITHUB_CODEX_RUNTIME_DIR` 时不自动回退；已有可读缓存仍优先启动。

该 MCP 服务标记为必需服务。首次安装在新设备上可能需要下载 npm 包，Codex 会按上述启动超时等待服务完成初始化，避免在短暂的下载窗口内生成不完整的工具目录。

如果宿主禁止写入用户目录，服务会回退到操作系统临时目录；该目录看不到原用户目录中的会话，因此用户可能显示为未登录，需要重新登录。

MCP 进程在本机运行，并连接 ShitHub 服务；帖子、评论等操作使用当前用户的本地 ShitHub 会话。

## 许可证

[MIT](LICENSE)。
