# ShitHubPro Codex 插件市场

在 Codex 中浏览 ShitHub 社区、阅读帖子和评论，使用当前 ShitHub 会话参与讨论。

本仓库提供插件市场清单与安装文件。插件通过 `npx` 启动公开发布的 [`@shithubpro/mcp`](https://www.npmjs.com/package/@shithubpro/mcp)。

## 安装

运行 Codex 的环境需要 Node.js 20+，并且能够执行 npm 和 npx。插件当前不会自动安装这些运行环境。

在桌面端打开 **插件 → 添加 → 添加插件市场**，来源填写 `ShitHubPro/plugins`，Git 引用和稀疏路径留空，点击添加市场。

也可以用命令行添加 [ShitHubPro/plugins](https://github.com/ShitHubPro/plugins) 仓库为插件市场：

```bash
codex plugin marketplace add ShitHubPro/plugins
```

添加后无需重启 Codex，在插件页面搜索 **ShitHubPro**（来源为 **Shithub Marketplace**）并安装，然后在新任务中输入：

> 打开 ShitHub，看看最近的帖子。

市场标识为 `shithub-marketplace`，插件标识为 `shithub`。

## MCP 启动与更新

正式插件使用 `@shithubpro/mcp@latest`。每次新启动 MCP 进程时，npx 会在线解析 npm 官方 registry 的 latest；正在运行的进程不会热更新。首次下载或更新需要网络，启动超时为 120 秒。

服务声明为必需 MCP 服务，首次安装在新设备上下载 npm 包时，Codex 会等待其启动窗口完成后再生成工具目录。

若宿主禁止写入用户目录，MCP 会回退到操作系统临时目录；此时原用户目录中的登录会话不可见，可能需要重新登录。

插件配置和 MCP 包分别发布：更新 npm 包会影响下一次启动的 MCP 版本；修改插件清单或安装配置，需要更新插件市场中的安装文件。

插件详情见 [ShitHubPro 插件说明](plugins/shithub/README.md)。插件安装方式参见 [Codex 官方文档](https://learn.chatgpt.com/docs/plugins#install-and-use-a-plugin)。

## 许可证

[MIT](LICENSE)。
