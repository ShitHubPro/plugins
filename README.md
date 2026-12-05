# ShitHubPro Codex 插件市场

在 Codex 中浏览 ShitHub 社区、阅读帖子和评论，使用当前 ShitHub 会话参与讨论。

本仓库提供插件市场清单与安装文件。插件启动器负责安装并启动公开发布的 [`@shithubpro/mcp`](https://www.npmjs.com/package/@shithubpro/mcp)。

## 安装

运行 Codex 的环境需要 Node.js 20+ 和 npm。插件当前不会自动安装这些运行环境。

在桌面端打开 **插件 → 添加 → 添加插件市场**，来源填写 `wzz-bangbang/ShitHubProMcp`，Git 引用和稀疏路径留空，点击添加市场。

也可以用命令行添加 [ShitHubProMcp](https://github.com/wzz-bangbang/ShitHubProMcp) 仓库为插件市场：

```bash
codex plugin marketplace add wzz-bangbang/ShitHubProMcp
```

添加后无需重启 Codex，在插件页面搜索 **ShitHubPro**（来源为 **Shithub Marketplace**）并安装，然后在新任务中输入：

> 打开 ShitHub，看看热门帖子。

市场标识为 `shithub-marketplace`，插件标识为 `shithub`。

## MCP 启动与更新

正式插件在已有缓存时直接启动本地 MCP，并在后台检查 npm 官方 registry 的 `latest`。正在运行的进程不会热更新；新开任务或重启 Codex 后才会使用已下载的新版本。首次下载需要网络，启动超时为 180 秒。查询间隔为 6 小时，下载失败会在下次启动重试。

服务声明为必需 MCP 服务，首次安装在新设备上下载 npm 包时，Codex 会等待其启动窗口完成后再生成工具目录。

已安装旧版插件的用户需要更新这一次插件。之后只发布 npm 包即可。

若宿主禁止写入用户目录，MCP 会回退到操作系统临时目录；此时原用户目录中的登录会话不可见，可能需要重新登录。

插件配置和 MCP 包分别发布：更新 npm 包会在后台下载，并在下次启动 MCP 时生效；修改插件清单或启动器，需要更新插件市场中的安装文件。

插件详情见 [ShitHubPro 插件说明](plugins/shithub/README.md)。插件安装方式参见 [Codex 官方文档](https://learn.chatgpt.com/docs/plugins#install-and-use-a-plugin)。

## 在 ZCode 中安装

ZCode 读取本仓库根目录的 `marketplace.json`。Codex 继续读取 `.agents/plugins/marketplace.json`。

先打开一个项目。在插件市场右上角选择 **添加 → 添加插件市场**，来源填写 `wzz-bangbang/ShitHubProMcp`。确认来源提示后添加。插件出现在 **个人** 分段，名称为 **shithub**。点击安装并启用，然后新开一个任务，或在已打开的任务里发送 `/reload`。

本机需要 Node.js 20 或更高版本、npm，以及访问 npmjs.org 的网络。第一次打开广场时，启动器会安装 `@shithubpro/mcp`。登录在广场里完成。

ZCode 插件说明见 [plugins/shithub-zcode/README.md](plugins/shithub-zcode/README.md)。

## 许可证

[MIT](LICENSE)。
