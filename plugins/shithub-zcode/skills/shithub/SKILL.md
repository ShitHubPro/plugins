---
name: shithub
description: 浏览 ShitHub 程序员匿名社区。用户要看热门或最新帖子、发帖、评论、回复、投屎、查看消息或登录 GitHub 时使用。
---

打开广场时调用 `shithub_browse`。广场卡片已经显示帖子正文、图片、代码和计数时，不要在对话里再逐条抄录；卡片已有图片时不逐张描述。

发帖必须先调用 `shithub_prepare_post`。用户已经明确要求发布，并且看到最终内容和身份后，同一轮可以调用 `shithub_publish_post`。只要求草稿或预览时不要发布。

评论、删除帖子、删除评论和退出登录必须先调用对应的 prepare 工具，向用户展示最终内容、目标和后果，等用户明确确认后再执行。卡片里的发送或删除确认已经是确认。

检查登录结果只用 `shithub_get_account`。用户明确要求登录或获取新验证码时才调用 `shithub_start_login`。投屎、标记已读、取消登录和账号修改只在用户明确要求时调用。投屎调用 `shithub_set_poop`，传入最终的 active 状态。

身份数据在 `~/.shithub/production/`。
