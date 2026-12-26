'use client'
import { useEffect, useState } from 'react'
import { Download, Share2, ArrowUpRight } from 'lucide-react'
import { hosted, catalog } from '@/lib/catalog'
import { titleOf, tools, type Tool } from '@/lib/common'
import { Copy, Notice } from './ui'

type Destination = Tool | 'home'
const title = '顺手铺 · 网页便利店'
const intro =
  '两份文件哪里改了？朋友哪天都有空？顺手铺把文档对比、盲选投票、截图打码、约时间、按名单收文件和临时协作放在了一个网页里。手机电脑都能用，无需注册。'
const ask = '试完点右上角「反馈」，告诉我哪一步不顺手。'

export default function Promote() {
  const [target, change] = useState<Destination>('home')
  const [native, ready] = useState(false)
  const [msg, warn] = useState('')
  const [portrait, orient] = useState(true)
  const [here, origin] = useState(hosted)
  useEffect(() => {
    const id = new URLSearchParams(location.search).get('tool') as Tool
    if (tools.includes(id)) change(id)
    origin(location.origin)
    ready(typeof navigator.share === 'function')
  }, [])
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
            <img src={image} alt="顺手铺六个工具和首页二维码，点开查看原图" />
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
