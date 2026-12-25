import { randomBytes, createHash } from 'node:crypto'
import { mkdirSync, existsSync, writeFileSync } from 'node:fs'
const url = new URL(process.argv[2] || 'http://127.0.0.1:4278')
if (
  url.protocol !== 'https:' &&
  !(url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname))
)
  throw new Error('请使用 HTTPS 站点或本地调试地址。')
if (url.username || url.password || url.search || url.hash || url.pathname !== '/')
  throw new Error('请仅填写站点源地址。')
const dir = 'outputs/inbox'
mkdirSync(dir, { recursive: true, mode: 0o700 })
if (existsSync(dir + '/index.html') || existsSync(dir + '/.dev.vars'))
  throw new Error('请先安全保存并移走旧凭据文件。')
const token = randomBytes(24).toString('hex')
const digest = createHash('sha256')
  .update('inbox.' + token)
  .digest('hex')
const html =
  '<!doctype html><meta charset="UTF-8"><meta name="referrer" content="no-referrer"><title>管理入口</title><h1>顺手铺 · 反馈收件箱</h1><p>本文件含管理凭据，请妥善保管，切勿转发。</p><a rel="noreferrer" href="' +
  url.origin +
  '/inbox#owner=' +
  token +
  '">打开收件箱</a>'
writeFileSync(dir + '/.dev.vars', 'FEEDBACK_HASH=' + digest + '\n', { mode: 0o600, flag: 'wx' })
writeFileSync(dir + '/index.html', html, { mode: 0o600, flag: 'wx' })
console.log('已写入 outputs/inbox。请将摘要配置到自己的服务端，切勿转发管理入口。')
