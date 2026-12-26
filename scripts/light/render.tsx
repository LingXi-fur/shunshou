import { renderToString, renderToStaticMarkup } from 'react-dom/server'
import Local from '../pages/main'
import Shop from '@/app/shop'
import { catalog, hosted, routes } from '@/lib/catalog'
import { titleOf, tools, type Tool, type Screen } from '@/lib/common'

export const localHome = () => renderToStaticMarkup(<Local />)
export function storefront(template: string) {
  const items: Screen[] = ['home', ...routes]
  return Object.fromEntries(
    items.map((page) => {
      const path = page === 'home' ? '/' : '/' + page
      const title = page === 'home' ? '顺手铺 · 网页便利店' : titleOf[page] + ' · 顺手铺'
      const description =
        page === 'home'
          ? '十二个免注册的小工具，核对名单、抽签分组、AA 分账、压图、转 PDF、打码和多人协作。'
          : page === 'try'
            ? '试用十二个工具的示例，体验名单核对、分组、分账和图片处理。'
            : page === 'share'
              ? '复制顺手铺介绍或下载横竖版二维码海报。'
              : (catalog[page as Tool]?.desc ?? titleOf[page])
      const tags = renderToStaticMarkup(
        <>
          <title>{title}</title>
          {page !== 'home' && !tools.includes(page as Tool) && !['try', 'share'].includes(page) && (
            <meta name="robots" content="noindex" />
          )}
          <meta name="description" content={description} />
          <meta property="og:title" content={title} />
          <meta property="og:description" content={description} />
          <meta property="og:type" content="website" />
          <meta property="og:image" content={hosted + '/share.png'} />
          <meta property="og:image:width" content="1200" />
          <meta property="og:image:height" content="630" />
          <meta property="og:locale" content="zh_CN" />
        </>,
      )
      const body = renderToString(<Shop page={page} />)
      return [
        path,
        template
          .replace('<!--meta-->', () => tags)
          .replace('data-screen="home"', 'data-screen="' + page + '"')
          .replace('<!--front-->', () => body),
      ]
    }),
  )
}
