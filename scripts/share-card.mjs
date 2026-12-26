import { chromium } from '@playwright/test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import {
  ListChecks,
  Shuffle,
  Wallet,
  Minimize2,
  GalleryVerticalEnd,
  FileImage,
  Files,
  Vote,
  ScanEye,
  CalendarRange,
  PackageOpen,
  PanelsTopLeft,
} from 'lucide-react'
import QRCode from 'qrcode'
import { readFileSync, writeFileSync } from 'node:fs'
import { zipSync } from 'fflate'
import { hosted } from '../lib/catalog.ts'

const origin = new URL(hosted).origin
const qr = await QRCode.toDataURL(origin + '/', {
  width: 284,
  margin: 4,
  errorCorrectionLevel: 'Q',
  color: { dark: '#192c53' },
})
const img = (name) =>
  'data:image/svg+xml;base64,' + readFileSync('public/' + name + '.svg').toString('base64')
const entries = [
  [ListChecks, '名单核对', '看谁还没交', '#3453cf', '#e9eeff'],
  [Shuffle, '抽签分组', '抽签或组队', '#127659', '#dff6ed'],
  [Wallet, 'AA 分账', '算清谁付给谁', '#c54e38', '#ffebe6'],
  [Minimize2, '图片压缩', '指定大小和像素', '#7046bf', '#efe9ff'],
  [GalleryVerticalEnd, '拼长图', '检查截图重叠', '#13738e', '#dff4f9'],
  [FileImage, '图片转 PDF', '作业合成一份', '#a45f07', '#fff1cd'],
  [Files, '版本对比', '找出改动之处', '#3453cf', '#e9eeff'],
  [Vote, '帮我选', '请朋友盲选', '#d24e39', '#ffebe6'],
  [ScanEye, '截图打码', '遮住敏感信息', '#127659', '#dff6ed'],
  [CalendarRange, '都有空吗', '一起约时间', '#7046bf', '#efe9ff'],
  [PackageOpen, '收齐了吗', '按名单收文件', '#a45f07', '#fff1cd'],
  [PanelsTopLeft, '临时小屋', '白板和待办', '#13738e', '#dff4f9'],
]
const features = entries
  .map(([Icon, title, detail, fg, bg]) => {
    const svg = renderToStaticMarkup(createElement(Icon, { size: 36, strokeWidth: 2, color: fg }))
    return (
      '<section><i style="background:' +
      bg +
      '">' +
      svg +
      '</i><div><b>' +
      title +
      '</b><p>' +
      detail +
      '</p></div></section>'
    )
  })
  .join('')
const browser = await chromium.launch({ executablePath: process.env.BROWSER_BIN || undefined })
try {
  const page = await browser.newPage({ viewport: { width: 1080, height: 1440 }, locale: 'zh-CN' })
  await page.setContent(`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><style>
 *{margin:0;box-sizing:border-box}
 body{padding:56px 60px;background:linear-gradient(145deg,#f4f7ff 0,#e5eeff 62%,#f0f5ff);color:#172b54;font-family:"PingFang SC","Noto Sans CJK SC","Microsoft Yahei",system-ui;position:relative;min-height:1440px}
 header,section,aside,main,i{display:flex;align-items:center}
 header{gap:18px;font-size:44px;font-weight:800}
 header img{width:72px}
 header span{font-size:22px;font-weight:700;color:#3354cc;letter-spacing:2px}
 header small{margin-left:auto;background:#fff;color:#3655bd;border-radius:36px;font-size:25px;padding:10px 26px;font-weight:600}
 h1{font-size:98px;letter-spacing:-3px;line-height:1.22;margin:33px 0 16px;text-align:center}
 u{text-decoration:none;background:linear-gradient(transparent 77%,#ffcf61 0)}
 h2{text-align:center;font-size:34px;color:#425a81;font-weight:500;letter-spacing:1px}
 main{height:296px;justify-content:center;position:relative}
 main:before{content:"";position:absolute;inset:12px -30px 12px;background:radial-gradient(circle,#b4c6f8 2.3px,transparent 2.6px) 0 0 / 36px 36px;mask-image:linear-gradient(to bottom,transparent,#0005 15%,#0008 70%,transparent)}
 main img{width:581px;position:relative}
 article{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:15px 18px;margin:14px 0 30px}
 section{background:#fff;gap:14px;padding:15px;border-radius:23px;box-shadow:0 5px 2px #203d8208;height:107px}
 i{width:62px;height:62px;border-radius:18px;justify-content:center;flex:none}
 b{font-size:30px;letter-spacing:.1px}
 p{font-size:22px;margin-top:6px;color:#506182}
 aside{position:absolute;bottom:43px;left:60px;right:60px;height:228px;justify-content:space-between;background:#253fae;color:white;border-radius:32px;padding:18px 21px 18px 44px}
 aside b{font-size:39px}aside p{font-size:27px;color:#f5f7ff;margin:10px 0 16px}aside img{width:192px;height:192px;border-radius:17px}
 aside strong{font-size:26px;font-weight:600;color:#ffde87;letter-spacing:.3px}
 </style>
 <header><img src="${img('favicon')}" />顺手铺<span>SHUNSHOU STORE</span><small>免注册 · 打开就能用</small></header>
 <h1>今天想<u>搞定</u>什么？</h1>
 <h2>十二个日常小工具，手机和电脑都能用</h2>
 <main><img src="${img('shop')}" /></main>
 <article>${features}</article>
 <aside><div><b>扫码试试顺手铺</b><p>哪里不好用，点右上角「反馈」告诉我。</p><strong>${new URL(origin).host}</strong></div><img src="${qr}"></aside>
 </html>`)
  await page.evaluate(() => document.fonts.ready)
  const fits = await page.evaluate(
    () =>
      [...document.querySelectorAll('section p, aside p')].every(
        (e) => e.getBoundingClientRect().height < 50,
      ) &&
      document.querySelector('aside').getBoundingClientRect().bottom <= 1410 &&
      document.querySelector('article').getBoundingClientRect().bottom + 12 <=
        document.querySelector('aside').getBoundingClientRect().top &&
      Array.from(document.querySelectorAll('section')).every((e) => e.scrollWidth <= e.clientWidth),
  )
  if (!fits) throw new Error('Check the Chinese font or line wrapping before publishing this poster.')
  await page.screenshot({ path: 'public/share-mobile.png' })
  await page.close()

  const wide = await browser.newPage({ viewport: { width: 1200, height: 630 }, locale: 'zh-CN' })
  await wide.setContent(`<!DOCTYPE html><html lang="zh-CN"><meta charset="utf-8"><style>
  *{box-sizing:border-box;margin:0}
  body{height:630px;padding:44px 63px 35px;background:linear-gradient(112deg,#f4f7ff,#dfebff);color:#182c54;font-family:"PingFang SC","Noto Sans CJK SC","Microsoft Yahei",system-ui;position:relative}
  header,section,i,footer {display:flex;align-items:center}
  header{gap:14px;font-size:39px;font-weight:800}
  header span{color:#3655c2;font-weight:700;letter-spacing:1.8px;margin-left:7px;font-size:19px}
  header img{width:60px}
  h1{font-size:67px;line-height:1.26;margin:17px 0 8px;letter-spacing:-2px}
  u{text-decoration:none;background:linear-gradient(transparent 78%,#ffcf61 0)}
  h2{font-size:25px;font-weight:500;color:#415674;margin:10px 0 18px}
  .shop{position:absolute;width:520px;right:28px;top:54px}
  article{display:grid;grid-template-columns:repeat(3,200px);gap:11px}
  section{gap:10px;padding:9px 13px;border-radius:16px;background:white;box-shadow:0 3px 1px #344ae408}
  section b{font-size:22px;white-space:nowrap}
  section p{display:none}
  i{width:39px;height:39px;border-radius:12px;justify-content:center}svg{width:25px}
  footer{position:absolute;bottom:46px;right:62px;gap:24px;align-items:end;text-align:right;font-size:26px;font-weight:750}
  footer small{display:block;font-size:18px;font-weight:500;color:#475e86;line-height:2.2}
  footer img{width:192px;border-radius:18px;box-shadow:0 7px 25px #253f8116}
  aside{position:absolute;bottom:44px;font-size:22px;color:#3452bc;font-weight:650}
  </style><header><img src="${img('favicon')}" />顺手铺<span>SHUNSHOU STORE</span></header>
  <h1>今天想<u>搞定</u>什么？</h1>
  <h2>十二个网页小工具，免注册，打开就能用。</h2>
  <img class="shop" src="${img('shop')}"/><article>${features}</article>
  <aside>${new URL(origin).host}</aside>
  <footer><div>扫码试试<small>欢迎来留反馈</small></div><img src="${qr}"/></footer></html>`)
  await wide.evaluate(() => document.fonts.ready)
  if (
    !(await wide.evaluate(
      () =>
        document.querySelector('article').getBoundingClientRect().bottom + 8 <
          document.querySelector('aside').getBoundingClientRect().top &&
        Array.from(document.querySelectorAll('section')).every((e) => e.scrollWidth <= e.clientWidth),
    ))
  )
    throw new Error('Check the wide card layout')
  await wide.screenshot({ path: 'public/share.png' })
} finally {
  await browser.close()
}

const text = readFileSync('docs/share.txt')
if (!text.toString('utf8').includes(origin + '/'))
  throw new Error('Update the address in docs/share.txt')
writeFileSync(
  'public/share-kit.zip',
  zipSync(
    {
      '顺手铺-介绍.txt': text,
      '顺手铺-横版.png': readFileSync('public/share.png'),
      '顺手铺-竖版.png': readFileSync('public/share-mobile.png'),
    },
    { mtime: new Date(2026, 11, 26, 0, 0, 0), level: 0 },
  ),
)
