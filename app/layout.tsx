import type { Metadata } from 'next'
import { hosted } from '@/lib/catalog'
import './globals.css'
import './shelf.css'
import './photos.css'
import './people.css'

export const metadata: Metadata = {
  metadataBase: new URL(hosted),
  title: { default: '顺手铺 · 网页便利店', template: '%s · 顺手铺' },
  description:
    '名单核对、抽签分组、AA 分账、图片压缩到指定 KB、拼长图、图片转 PDF、版本对比、截图打码。还能收文件、发起盲选、约时间和临时协作。',
  icons: { icon: '/favicon.svg' },
  referrer: 'no-referrer',
  openGraph: {
    images: [{ url: '/share.png', width: 1200, height: 630, alt: '顺手铺 · 网页便利店' }],
    type: 'website',
    title: '顺手铺 · 网页便利店',
    description: '十二个日常工具。查缺交、分组、AA 分账、压图和转 PDF，也能一起投票、约时间、收文件。',
    locale: 'zh_CN',
  },
}
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  )
}
