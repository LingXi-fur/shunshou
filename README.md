# 顺手铺 · 网页便利店

[打开顺手铺](https://shunshou.quietflame35.chatgpt.site/) · [试用示例](https://shunshou.quietflame35.chatgpt.site/try) · [分享给朋友](https://shunshou.quietflame35.chatgpt.site/share) · [站内反馈](https://shunshou.quietflame35.chatgpt.site/feedback) · [公开讨论](https://github.com/LingXi-fur/shunshou/issues)

六个日常小工具，浏览器打开就能用。自己处理文档和截图时，内容默认留在本机。需要朋友一起参与时，创建一个有时限的房间，发出参与链接即可。

[![顺手铺的六个工具与网站二维码](public/share.png)](https://shunshou.quietflame35.chatgpt.site/)

如果主站暂时打不开，可使用 [本机工具备用站](https://lingxi-fur.github.io/shunshou/)。文档和图片对比、截图打码能在这个入口独立运行。多人功能需要主站。

## 今天想搞定什么？

| 打开工具 | 可以直接做什么 |
| --- | --- |
| [版本对比](https://shunshou.quietflame35.chatgpt.site/diff) | 对比文字、TXT、DOCX 正文、文字版 PDF。图片可以并排看、拉动分隔线或标出变化区域。支持主动创建只读分享。 |
| [帮我选](https://shunshou.quietflame35.chatgpt.site/pick) | 文字或图片匿名盲选，选一项或两两对决，支持投后看结果、改投和留言。 |
| [截图打码](https://shunshou.quietflame35.chatgpt.site/mask) | 本机检测号码、邮箱、二维码等疑似敏感区域，支持手动画框、替换昵称、逐张确认和 ZIP 下载。 |
| [都有空吗](https://shunshou.quietflame35.chatgpt.site/time) | 收集三档空闲程度，排除必到成员来不了的时段。支持匿名汇总、时区切换、日历文件。 |
| [收齐了吗](https://shunshou.quietflame35.chatgpt.site/collect) | 用名单收文件，限制后缀及大小，统一命名、复制缺交提醒、下载 ZIP。 |
| [临时小屋](https://shunshou.quietflame35.chatgpt.site/desk) | 跨设备剪贴板、聊天、留言墙、共享白板和待办，也能快速开临时投票或收集箱。 |

## 先试一分钟

不准备文件也能试。先用 [投票示例](https://shunshou.quietflame35.chatgpt.site/try?tool=pick) 选个周末去处，或在 [收集箱示例](https://shunshou.quietflame35.chatgpt.site/try?tool=collect) 模拟补交并下载示例 ZIP。六个示例都只在浏览器里运行，离开即清空。

想邀请朋友时，打开「帮我选」，填一个问题和两个选项。创建后点「邀请参与」，让朋友扫码或用另一个浏览器打开参与链接。提交选择后，发起页会自动同步，也可以点刷新图标。最后进入「管理」解散房间。

**地址栏里的管理链接请自己保留。** 参与链接与管理链接分开。管理链接持有人可以解散房间，浏览器清除记录后不提供找回服务。

## 使用边界

- 不要求注册。参与记录由每个房间单独的浏览器标识区分，换设备可能重复提交。投票适合日常选择，名单不能验证真实身份。
- 创建房间会发送房间内容或文件。持有参与链接的人可以转发它。服务未提供端到端加密，请勿处理机密、证件或敏感档案。
- 文件收集每份最多 12 MB，每箱共 80 MB、最多 160 份。仅检查后缀和大小，无病毒扫描。截止和过期分开设置，务必在过期前下载。
- 房间可选 10 分钟至 30 天内的若干时长，具体随工具而异。到期后停止访问，过期数据由后续访问分批清理。自动同步使用轮询，切到后台会暂停。
- 打码识别可能漏检、误报。框选后请逐张复核。图片对比最长边 2400 像素，打码最长边 4096 像素。只读图片分享会进一步压缩。
- 文字对比提取正文，不处理扫描 PDF 或页面版式。PDF 最多 120 页，单侧文字最多 75,000 字符。

## 本地开发

使用 Node.js 24 和 npm。项目基于 React、TypeScript、Vinext、Cloudflare Workers、D1 和 R2。本地模式使用 Wrangler 的模拟存储。完整的协作功能依赖服务端，单独把前端放到静态托管无法同步。

```sh
npm ci
npm run build
npm run db:local
npm start
```

首次初始化数据库时执行一次 `npm run db:local`。数据库保存在 `.wrangler/state`，后续启动不重复应用同一条迁移。生产构建预览默认位于 `http://127.0.0.1:4278`。开发热更新另用 `npm run dev`。构建和开发脚本会从固定依赖准备 OCR 模型和 PDF 工作线程，无需配置外部模型服务。

### 验证

```sh
npm test
npm run typecheck
# 保持另一个终端中的本地预览运行
npm run test:rooms
npx playwright install chromium
npm run test:ui
npm run test:features

# 构建并单独测试 GitHub Pages 备用站
npm run build:pages
npm run test:pages
```

浏览器测试可用 `BROWSER_BIN` 指定已安装的 Chromium 路径。接口与浏览器测试只面向回环地址，使用虚构内容和独立浏览器身份。测试会写入本地数据，短时间大量重复运行可能触发限流。收件箱测试只接受本地调试地址，未生成测试入口时会明确跳过。

## 部署与反馈

[部署说明](docs/deploy.md) · [更新记录](CHANGELOG.md) · [分享文案](docs/share.md)

反馈表只保存工具、类别、留言和回执信息。站内反馈只供维护者查看，保留 90 天。维护者可以按工具、类型和关键词筛选，再导出当前结果。公开问题请使用 [GitHub Issues](https://github.com/LingXi-fur/shunshou/issues/new/choose)，请先删除个人信息、文件和访问凭据。

本项目的原创代码采用 [MIT](LICENSE) 许可。依赖、字体、识别模型和其他第三方组件遵循各自许可，详见 [第三方说明](THIRD_PARTY.md)。
