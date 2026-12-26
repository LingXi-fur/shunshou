'use client'
import { useState } from 'react'
import { Download, Share2, ArrowUpRight } from 'lucide-react'
import { hosted, catalog } from '@/lib/catalog'
import { titleOf, tools, type Tool } from '@/lib/common'
import { Copy, Notice, useBrowserReady } from './ui'

type Destination = Tool | 'home'
const title = '顺手铺 · 网页便利店'
const intro =
  '照片要压到 200 KB？几张作业图要交成一份 PDF？试试顺手铺。图片压缩、拼长图和转 PDF 都在浏览器里完成。还能对比文件、给截图打码、收作业、投票、约时间和临时协作。手机电脑打开就能用，无需注册。'
const ask = '试完点右上角「反馈」，告诉我哪一步不顺手。'

export default function Promote() {
  const ready = useBrowserReady()
  const [selected, change] = useState<Destination>()
  const desired = (ready ? new URLSearchParams(location.search).get('tool') : null) as Tool
  const target = selected ?? (tools.includes(desired) ? desired : 'home')
  const native = ready && typeof navigator.share === 'function'
  const [msg, warn] = useState('')
  const [portrait, orient] = useState(true)
  const here = ready ? location.origin : hosted
  // Always construct the destination from a fixed route. Room keys and queries are never copied.
  const url = here + '/' + (target === 'home' ? '' : target)
  const pitch =
    target === 'home'
      ? intro
      : '试试顺手铺的「' +
        titleOf[target] +
        '」吧。' +
        catalog[target].desc +
        '打开网页就能用，无需注册。'
  const message = pitch + '\n\n' + url + '\n\n' + ask
  const image = portrait ? '/share-mobile.png' : '/share.png'
  async function send() {
    warn('')
    try {
      await navigator.share({ title, text: pitch + '\n' + ask, url })
    } catch (e) {
      if (!(e instanceof DOMException && e.name === 'AbortError'))
        warn('这台设备暂时无法打开分享菜单，请复制介绍或保存配图。')
    }
  }
  return (
    <div className="stack">
      <div className="page-heading">
        <span className="mark blue">
          <Share2 />
        </span>
        <div>
          <h1>分享顺手铺</h1>
          <p>发给朋友一段介绍，或保存带二维码的配图。</p>
        </div>
      </div>
      <div className="share-columns">
        <section className="panel stack">
          <h2>发一段介绍</h2>
          <label className="field">
            推荐给朋友
            <select
              value={target}
              onChange={(e) => {
                change(e.target.value as Destination)
                warn('')
              }}
            >
              <option value="home">顺手铺 · 全部工具</option>
              {tools.map((t) => (
                <option value={t} key={t}>
                  {titleOf[t]}
                </option>
              ))}
            </select>
          </label>
          <textarea
            readOnly
            aria-label="转发介绍"
            value={message}
            rows={11}
            onFocus={(e) => e.currentTarget.select()}
          />
          <p className="small muted">这里只分享公开页面。邀请别人加入房间，请用房间里的「邀请参与」。</p>
          <div className="actions">
            <Copy value={message} label="复制介绍" className="btn primary" />
            <Copy value={url} label="复制链接" />
            {native && (
              <button className="btn" onClick={send}>
                <Share2 />
                系统分享
              </button>
            )}
          </div>
          <Notice bad>{msg}</Notice>
          <a className="text-link small" href={url} target="_blank" rel="noreferrer">
            预览朋友会打开的页面 <ArrowUpRight />
          </a>
        </section>
        <section className="panel stack">
          <div className="row between">
            <h2>带上配图</h2>
            <div className="tabs">
              <button aria-pressed={portrait} onClick={() => orient(true)}>
                竖版
              </button>
              <button aria-pressed={!portrait} onClick={() => orient(false)}>
                横版
              </button>
            </div>
          </div>
          <a className="poster-preview" href={image} target="_blank" rel="noreferrer">
            <img src={image} alt="顺手铺九个工具和首页二维码，点开查看原图" />
          </a>
          <p className="muted small">二维码打开顺手铺首页。手机上也可以点开原图，长按保存。</p>
          <a
            className="btn primary"
            download={portrait ? '顺手铺-竖版.png' : '顺手铺-横版.png'}
            href={image}
          >
            <Download />
            保存{portrait ? '竖' : '横'}版配图
          </a>
          <a className="btn" download="顺手铺-转发包.zip" href="/share-kit.zip">
            <Download />
            下载两张配图和介绍文案
          </a>
        </section>
      </div>
    </div>
  )
}
