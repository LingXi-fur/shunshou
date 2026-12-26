# 顺手铺 · 网页便利店

[打开顺手铺](https://shunshou.quietflame35.chatgpt.site/) · [试用示例](https://shunshou.quietflame35.chatgpt.site/try) · [分享给朋友](https://shunshou.quietflame35.chatgpt.site/share) · [站内反馈](https://shunshou.quietflame35.chatgpt.site/feedback) · [公开讨论](https://github.com/LingXi-fur/shunshou/issues)

九个日常小工具，浏览器打开就能用。压图、拼图和转 PDF 时，图片留在本机。需要朋友一起参与时，创建一个有时限的房间，发出参与链接即可。

[![顺手铺的九个工具与网站二维码](public/share.png)](https://shunshou.quietflame35.chatgpt.site/)

如果主站暂时打不开，可使用 [本机工具备用站](https://lingxi-fur.github.io/shunshou/)。图片压缩、拼长图、图片转 PDF、版本对比和截图打码都能在这个入口独立运行。多人功能需要主站。

## 今天想搞定什么？

| 打开工具 | 可以直接做什么 |
| --- | --- |
| [图片压缩](https://shunshou.quietflame35.chatgpt.site/compress) | 为每张图指定 KB 上限，自动缩小或固定像素。支持补边、逐张调整裁切位置、复制设置链接和 ZIP 下载。 |
| [拼长图](https://shunshou.quietflame35.chatgpt.site/stitch) | 上下或左右拼接，调顺序、裁边、旋转、设间距。竖排可检查重叠，确认后再裁。 |
| [图片转 PDF](https://shunshou.quietflame35.chatgpt.site/pdf) | 一图一页，A4 自动横竖排版或按图片比例输出，支持限制整份 PDF 大小。 |
| [版本对比](https://shunshou.quietflame35.chatgpt.site/diff) | 对比文字、TXT、DOCX 正文、文字版 PDF。图片可以并排看、拉动分隔线或标出变化区域。支持主动创建只读分享。 |
| [帮我选](https://shunshou.quietflame35.chatgpt.site/pick) | 文字或图片匿名盲选，选一项或两两对决，支持投后看结果、改投和留言。 |
| [截图打码](https://shunshou.quietflame35.chatgpt.site/mask) | 本机检测号码、邮箱等，可单独查二维码和条码。支持中途停止、手动画框、替换昵称，核对后复制打码图或下载 ZIP。 |
| [都有空吗](https://shunshou.quietflame35.chatgpt.site/time) | 收集三档空闲程度，排除必到成员来不了的时段。支持匿名汇总、时区切换、日历文件。 |
| [收齐了吗](https://shunshou.quietflame35.chatgpt.site/collect) | 用名单收文件，限制后缀及大小。提交人可先在本机处理图片，选中成品后再确认上传。发起人可统一命名、复制缺交提醒和打包下载。 |
| [临时小屋](https://shunshou.quietflame35.chatgpt.site/desk) | 跨设备剪贴板、聊天、留言墙、共享白板和待办，也能快速开临时投票或收集箱。 |

## 先试一分钟

不准备文件也能试。打开 [三张明信片转 PDF](https://shunshou.quietflame35.chatgpt.site/try?tool=pdf)，把第二张移到前面，保留「逐页自动」后点「生成 PDF」，预览或下载成品。也可以用 [投票示例](https://shunshou.quietflame35.chatgpt.site/try?tool=pick) 选个周末去处，或在 [收集箱示例](https://shunshou.quietflame35.chatgpt.site/try?tool=collect) 模拟补交并下载示例 ZIP。九个示例都只在浏览器里运行，离开即清空。

要让大家按同样要求交照片，可以分享 [200 KB、480 × 640、完整保留](https://shunshou.quietflame35.chatgpt.site/compress?kb=200&format=jpg&fit=pad&w=480&h=640)。修改后点「复制设置链接」即可生成自己的要求。链接只包含参数，不带照片、文件名或逐张裁切位置。

发聊天截图前，打开 [打码练习卡](https://shunshou.quietflame35.chatgpt.site/try?tool=mask)，试试「只查二维码和条码」。它不加载文字模型，也不会检查文字。完整识别时可以随时停止，已有遮盖会保留。亲自核对后点「复制打码图」，再粘贴到聊天框。浏览器限制复制时可导出 PNG。

想邀请朋友时，打开「帮我选」，填一个问题和两个选项。创建后点「邀请参与」，让朋友扫码或用另一个浏览器打开参与链接。提交选择后，发起页会自动同步，也可以点刷新图标。最后进入「管理」解散房间。

**地址栏里的管理链接请自己保留。** 参与链接与管理链接分开。管理链接持有人可以解散房间，浏览器清除记录后不提供找回服务。

## 图片工具说明

- 从压图、拼图或转 PDF 任意一项开始。点工具上方的切换按钮可以保留本批图片、顺序和旋转方向。拼图裁边只影响长图。离开或刷新前请下载成品。
- 选择、拖入或粘贴静态 JPG、PNG、WebP。一次最多 24 张，单张不超过 25 MiB、5500 万像素，合计不超过 120 MiB。大图在低内存设备上可能失败，可降低尺寸或分批处理。
- 文件大小按 1 KB = 1000 字节测量。选择自动缩小会依次尝试编码和降分辨率。指定宽高后，如无法满足上限，会提示调整，不会擅自更改尺寸。转 JPG 或 PDF 时透明处填白。PNG、WebP 可保留透明。浏览器缺少原生 WebP 编码时，会按需从本站加载兼容编码器，处理结束或取消时释放。
- 长图整体限制为 1200 万像素、最长边 14500 像素，必要时等比缩小。可先批量去掉重复的手机顶栏和底栏，再检查重叠。同宽图片在 4800 像素高以内按原始像素行比对候选接缝，更长或混合宽度的图片会缩小或换算后比对。纯色、动效或重复纹理容易误判，应用前后请核对接缝。
- 每张图转成一页 PDF。限制整份大小时会按页分配空间，必要时调低清晰度。文件不含可搜索文字层。
- 收集箱的 MB 限额按 1,048,576 字节计算。编辑器自动匹配发起人指定的格式与容量。点「使用这份文件」后只回填表单，「确认提交」才会上传。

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

首次初始化数据库时执行一次 `npm run db:local`。数据库保存在 `.wrangler/state`，后续启动不重复应用同一条迁移。生产构建预览默认位于 `http://127.0.0.1:4278`。开发热更新另用 `npm run dev`。构建和开发脚本会从固定依赖准备 OCR 模型、WebP 兼容编码器和 PDF 工作线程，无需配置外部模型服务。

### 验证

```sh
npm test
npm run typecheck
npm run lint
# 保持另一个终端中的本地预览运行
npm run test:rooms
npx playwright install chromium
npm run test:ui
npm run test:features

# 构建并单独测试 GitHub Pages 备用站
npm run build:pages
npm run test:pages
```

只改图片工具时，可运行 `npm run test:pictures` 检查像素、PDF 渲染、压缩上限和收件回执。完整的 `test:ui` 也会执行这组测试。

浏览器测试可用 `BROWSER_BIN` 指定已安装的 Chromium 路径。接口与浏览器测试只面向回环地址，使用虚构内容和独立浏览器身份。测试会写入本地数据，短时间大量重复运行可能触发限流。收件箱测试只接受本地调试地址，未生成测试入口时会明确跳过。

## 部署与反馈

[部署说明](docs/deploy.md) · [更新记录](CHANGELOG.md) · [分享文案](docs/share.md)

反馈表只保存工具、类别、留言和回执信息。站内反馈只供维护者查看，保留 90 天。维护者可以按工具、类型和关键词筛选，再导出当前结果。公开问题请使用 [GitHub Issues](https://github.com/LingXi-fur/shunshou/issues/new/choose)，请先删除个人信息、文件和访问凭据。

本项目的原创代码采用 [MIT](LICENSE) 许可。依赖、字体、识别模型和其他第三方组件遵循各自许可，详见 [第三方说明](THIRD_PARTY.md)。
