# ShitHub Codex 插件市场

在 Codex 中浏览 ShitHub 社区、阅读帖子和评论，使用当前 ShitHub 会话参与讨论。

本仓库提供插件市场清单与安装文件。插件通过 `npx` 启动公开发布的 [`@shithubpro/mcp-server`](https://www.npmjs.com/package/@shithubpro/mcp-server)。

## 安装

运行 Codex 的环境需要 Node.js 20+，并且能够执行 npm 和 npx。插件当前不会自动安装这些运行环境。

添加 [ShitHubProMcp](https://github.com/wzz-bangbang/ShitHubProMcp) 仓库为插件市场：

```bash
codex plugin marketplace add wzz-bangbang/ShitHubProMcp
```

重启 Codex，在插件目录中选择 **Shithub Marketplace** 来源，安装 **ShitHub**，然后在新任务中输入：

> 打开 ShitHub，看看最近的帖子。

市场标识为 `shithub-marketplace`，插件标识为 `shithub`。

## MCP 启动与更新

正式插件使用 `@shithubpro/mcp-server@latest`。每次新启动 MCP 进程时，npx 会在线解析 npm 官方 registry 的 latest；正在运行的进程不会热更新。首次下载或更新需要网络，启动超时为 120 秒。

插件配置和 MCP 包分别发布：更新 npm 包会影响下一次启动的 MCP 版本；修改插件清单或安装配置，需要更新插件市场中的安装文件。

插件详情见 [ShitHub 插件说明](plugins/shithub/README.md)。插件安装方式参见 [Codex 官方文档](https://developers.openai.com/plugins/build/plugins#add-a-marketplace-from-the-cli)。

## 许可证

[MIT](LICENSE)。
