import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import { catalog, routes } from '@/lib/catalog'
import { tools, titleOf, type Screen, type Tool } from '@/lib/common'
import Shop from '../shop'

type Props = { params: Promise<{ tool: string }> }
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const s = (await params).tool as Screen
  if (!routes.includes(s)) return { title: '页面不存在', robots: { index: false } }
  const title = titleOf[s],
    description =
      s === 'try'
        ? '用示例名单分组，试算出游账单，也能体验压图、投票和收文件，无需创建房间。'
        : s === 'share'
          ? '复制可转发的介绍，保存顺手铺二维码海报。'
          : catalog[s as Tool]?.desc
  return {
    title,
    description,
    robots: { index: tools.includes(s as Tool) || s === 'try' || s === 'share' },
    openGraph: {
      images: [{ url: '/share.png', width: 1200, height: 630, alt: '顺手铺 · 网页便利店' }],
      title: title + ' · 顺手铺',
      description,
    },
  }
}
export default async function ToolPage({ params }: Props) {
  const s = (await params).tool as Screen
  if (!routes.includes(s)) notFound()
  return <Shop page={s} />
}
