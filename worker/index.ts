import handler from 'vinext/server/fetch-handler'
import { api } from './api'

const worker = {
  async fetch(request: Request, env: Cloudflare.Env, ctx: ExecutionContext) {
    if (new URL(request.url).pathname.startsWith('/api/')) {
      return api(request, env, (promise) => ctx.waitUntil(promise))
    }
    const res = await handler.fetch(request, env, ctx)
    const result = new Response(res.body, res)
    result.headers.set('Referrer-Policy', 'no-referrer')
    result.headers.set('X-Content-Type-Options', 'nosniff')
    result.headers.set('Permissions-Policy', 'geolocation=(), microphone=(), camera=()')
    return result
  },
}
export default worker
