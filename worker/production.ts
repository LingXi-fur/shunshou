import { app } from './http'

declare const __STORE_PAGES__: Record<string, string>
const pages = __STORE_PAGES__
const missing =
  '<!doctype html><html lang="zh-CN"><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>页面不存在 · 顺手铺</title><main><h1>这个页面不存在</h1><a href="/">回到顺手铺</a></main></html>'

// Only fixed public HTML is pre-rendered. Never interpolate a request, hash,
// visitor identifier, room, or inbox into a document.
export default app((request) => {
  if (request.method !== 'GET' && request.method !== 'HEAD')
    return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } })
  const path = new URL(request.url).pathname.replace(/\/+$/, '') || '/'
  const found = Object.hasOwn(pages, path)
  return new Response(request.method === 'HEAD' ? null : found ? pages[path] : missing, {
    status: found ? 200 : 404,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': path === '/inbox' ? 'private, no-store' : 'no-cache',
    },
  })
})
