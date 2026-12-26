# 第三方组件

以下为本版本直接使用的主要组件。具体依赖和版本见 `package-lock.json`，各自许可声明以对应包内的原文为准。

| 组件 | 许可或说明 |
| --- | --- |
| React、Next.js、Vinext、Zod、fflate、qrcode | MIT |
| Lucide | ISC，另含来自 Feather 的 MIT 图标 |
| jsdiff | BSD-3-Clause |
| @jsquash/webp 编码器 | Apache-2.0。内含 libwebp，BSD-3-Clause，发布包附两份许可。 |
| PDF.js、Tesseract.js、Tesseract.js Core、jsQR、Drizzle ORM | Apache-2.0 |
| @tesseract.js-data/chi_sim、@tesseract.js-data/eng | npm 封装为 MIT，语言文件沿用 Tesseract 数据来源的许可 |
| Sites Vite 构建集成 | [MIT 许可原文](scripts/vite/sites-vite-plugin.LICENSE) |

WebP 兼容编码器、OCR 语言数据、识别引擎、PDF 工作线程及字符映射在本机构建时从依赖包复制到 `public/engine`。工作线程不会把用户截图或 PDF 发给第三方识别服务。GitHub 图标用于标识仓库入口，归其权利人所有。
