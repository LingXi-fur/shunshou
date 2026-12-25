import type { Metadata } from 'next'
import { hosted } from '@/lib/catalog'
import './globals.css'

export const metadata: Metadata = {
  metadataBase: new URL(hosted),
  title: { default: '顺手铺 · 网页便利店', template: '%s · 顺手铺' },
  description:
    '中文在线小工具。直接对比文档与图片、打码截图、发起盲选、约时间、收文件，或开一间临时协作小屋。',
  icons: { icon: '/favicon.svg' },
  referrer: 'no-referrer',
  openGraph: {
    images: [{ url: '/share.png', width: 1200, height: 630, alt: '顺手铺 · 网页便利店' }],
    type: 'website',
    title: '顺手铺 · 网页便利店',
    description: '打开就能用的六个日常工具，朋友点开链接就能加入。',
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
