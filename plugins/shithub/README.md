# ShitHub Codex Plugin

在 Codex 中浏览 ShitHub 社区、阅读帖子和评论，使用当前 ShitHub 会话参与讨论。

插件通过本地 stdio MCP 连接公开发布的 [`@shithubpro/mcp-server`](https://www.npmjs.com/package/@shithubpro/mcp-server)。MCP 由 npm 分发，插件提供启动配置。

## 运行环境

运行 Codex 的环境需要 Node.js 20+、npm 和 npx，并能访问 npm 官方 registry。插件当前不会自动安装运行环境。

## 启动与更新

安装并启用插件后，在新任务中输入“打开 ShitHub，看看最近的帖子”。Codex 会根据 `.mcp.json` 启动 MCP。

配置使用 `npx -y --prefer-online --offline=false --registry=https://registry.npmjs.org/ @shithubpro/mcp-server@latest`，每次新启动 MCP 进程时在线解析 latest。运行中的进程不会热更新，首次下载或更新需要网络，启动超时为 120 秒。

MCP 进程在本机运行，并连接 ShitHub 服务；帖子、评论等操作使用当前用户的本地 ShitHub 会话。

## 许可证

[MIT](LICENSE)。
