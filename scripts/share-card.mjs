import { chromium } from '@playwright/test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { Files, Vote, ScanEye, CalendarRange, PackageOpen, PanelsTopLeft } from 'lucide-react'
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
  [Files, '版本对比', '看看两份文件改了哪里', '#3453cf', '#e9eeff'],
  [Vote, '帮我选', '让朋友盲选一张头像', '#d24e39', '#ffebe6'],
  [ScanEye, '截图打码', '遮住号码、邮箱和二维码', '#127659', '#dff6ed'],
  [CalendarRange, '都有空吗', '找出大家都有空的时段', '#7046bf', '#efe9ff'],
  [PackageOpen, '收齐了吗', '按名单收文件，一键打包', '#a45f07', '#fff1cd'],
  [PanelsTopLeft, '临时小屋', '传文字、画白板、列待办', '#13738e', '#dff4f9'],
]
const features = entries
  .map(([Icon, title, detail, fg, bg]) => {
    const svg = renderToStaticMarkup(createElement(Icon, { size: 44, strokeWidth: 2, color: fg }))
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
 h1{font-size:98px;letter-spacing:-3px;line-height:1.22;margin:44px 0 16px;text-align:center}
 u{text-decoration:none;background:linear-gradient(transparent 77%,#ffcf61 0)}
 h2{text-align:center;font-size:34px;color:#425a81;font-weight:500;letter-spacing:1px}
 main{height:350px;justify-content:center;position:relative}
 main:before{content:"";position:absolute;inset:12px -30px 12px;background:radial-gradient(circle,#b4c6f8 2.3px,transparent 2.6px) 0 0 / 36px 36px;mask-image:linear-gradient(to bottom,transparent,#0005 15%,#0008 70%,transparent)}
 main img{width:700px;position:relative}
 article{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:18px 20px;margin:14px 0 30px}
 section{background:#fff;gap:22px;padding:24px;border-radius:25px;box-shadow:0 5px 2px #203d8208;height:132px}
 i{width:82px;height:82px;border-radius:23px;justify-content:center;flex:none}
 b{font-size:34px;letter-spacing:.5px}
 p{font-size:25px;margin-top:6px;color:#506182}
 aside{height:228px;justify-content:space-between;background:#253fae;color:white;border-radius:32px;padding:18px 21px 18px 44px}
 aside b{font-size:39px}aside p{font-size:27px;color:#f5f7ff;margin:10px 0 16px}aside img{width:192px;height:192px;border-radius:17px}
 aside strong{font-size:26px;font-weight:600;color:#ffde87;letter-spacing:.3px}
 </style>
 <header><img src="${img('favicon')}" />顺手铺<span>SHUNSHOU STORE</span><small>免注册 · 打开就能用</small></header>
 <h1>今天想<u>搞定</u>什么？</h1>
 <h2>六个日常小工具，手机和电脑都能用</h2>
 <main><img src="${img('shop')}" /></main>
 <article>${features}</article>
 <aside><div><b>扫码试试顺手铺</b><p>哪里不好用，点右上角「反馈」告诉我。</p><strong>${new URL(origin).host}</strong></div><img src="${qr}"></aside>
 </html>`)
  await page.evaluate(() => document.fonts.ready)
  const fits = await page.evaluate(
    () =>
      [...document.querySelectorAll('section p, aside p')].every(
        (e) => e.getBoundingClientRect().height < 50,
      ) && document.querySelector('aside').getBoundingClientRect().bottom <= 1410,
  )
  if (!fits) throw new Error('Check the Chinese font or line wrapping before publishing this poster.')
  await page.screenshot({ path: 'public/share-mobile.png' })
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
