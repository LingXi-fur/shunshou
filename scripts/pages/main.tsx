import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Minimize2,
  GalleryVerticalEnd,
  FileImage,
  ArrowUpRight,
  CalendarRange,
  Files,
  Layers3,
  MessageSquarePlus,
  PackageOpen,
  PanelsTopLeft,
  ScanEye,
  ShieldCheck,
  Vote,
} from 'lucide-react'
import Pictures from '@/app/pictures'
import { isImageMode } from '@/lib/image-plan'
import Compare from '@/app/compare'
import Mask from '@/app/mask'
import { Copy } from '@/app/ui'
import { catalog, github, hosted } from '@/lib/catalog'
import { titleOf } from '@/lib/common'
import '@/app/globals.css'
import '@/app/photos.css'
import './pages.css'

const local = ['compress', 'stitch', 'pdf', 'diff', 'mask'] as const
const online = ['pick', 'time', 'collect', 'desk'] as const
const icons = {
  compress: Minimize2,
  stitch: GalleryVerticalEnd,
  pdf: FileImage,
  diff: Files,
  mask: ScanEye,
  pick: Vote,
  time: CalendarRange,
  collect: PackageOpen,
  desk: PanelsTopLeft,
}
type Tool = (typeof local)[number]
function current() {
  return local.find((id) => location.hash === '#' + id)
}
function Mark({ id }: { id: Tool }) {
  const Icon = icons[id]
  return (
    <span className={'mark ' + catalog[id].hue}>
      <Icon size={29} />
    </span>
  )
}
function Home() {
  return (
    <>
      <section className="hero">
        <div className="hero-copy">
          <div className="wordmark">
            <span /> SHUNSHOU STORE
          </div>
          <h1>
            文件留在<span>本机</span>
          </h1>
          <p>压缩、拼图、转 PDF、对比文件和打码。无需登录。</p>
        </div>
        <img src="./shop.svg" width="508" height="240" alt="" fetchPriority="high" />
      </section>
      <div className="row between shelf-head">
        <h2>本机工具</h2>
        <span className="tag muted small">
          <ShieldCheck size={17} />
          文件不上传
        </span>
      </div>
      <div className="shelf local-shelf">
        {local.map((id) => (
          <a className={'product ' + catalog[id].hue} href={'#' + id} key={id}>
            <div className="row between">
              <Mark id={id} />
              <span className="product-tag">{catalog[id].tag}</span>
            </div>
            <h3>{titleOf[id]}</h3>
            <p>
              {isImageMode(id)
                ? catalog[id].desc
                : id === 'diff'
                  ? '对比文字、PDF、DOCX 或图片，导出改动。'
                  : '识别号码、邮箱和二维码，逐张检查后打包下载。'}
            </p>
          </a>
        ))}
      </div>
      <div className="row between shelf-head">
        <h2>和朋友一起用</h2>
        <span className="muted small">在主站打开</span>
      </div>
      <div className="online-list">
        {online.map((id) => {
          const Icon = icons[id]
          return (
            <a className={'product ' + catalog[id].hue} key={id} href={hosted + '/' + id}>
              <Icon aria-hidden="true" />
              <span>{titleOf[id]}</span>
              <ArrowUpRight size={16} aria-label="前往主站" />
            </a>
          )
        })}
      </div>
      <p className="muted small footnote">
        首次识别文字需下载识别模型。关闭页面后，本机处理的内容不会保存在顺手铺。
      </p>
    </>
  )
}
function App() {
  const [tool, setTool] = useState(current)
  useEffect(() => {
    const onHash = () => {
      setTool(current())
      window.scrollTo(0, 0)
    }
    addEventListener('hashchange', onHash)
    return () => removeEventListener('hashchange', onHash)
  }, [])
  useEffect(() => {
    document.title = (tool ? titleOf[tool] + ' · ' : '') + '顺手铺 · 本机工具'
  }, [tool])
  const feedback = hosted + '/feedback?tool=' + (tool || 'home')
  return (
    <>
      <header className="navbar">
        <div className="wrap nav-inner">
          <a className="brand" href="#">
            <img src="./favicon.svg" alt="" width="38" height="38" />
            顺手铺
          </a>
          <nav aria-label="全站导航">
            <a href={hosted + '/'}>
              主站 <ArrowUpRight />
            </a>
            <a className="nav-feedback" href={feedback} target="_blank" rel="noreferrer">
              <MessageSquarePlus />
              反馈
            </a>
          </nav>
        </div>
      </header>
      <main className={'wrap ' + (tool ? 'inside' : 'home')}>
        {tool ? (
          <>
            <div className="breadcrumbs">
              <a href="#">
                <Layers3 /> 本机工具
              </a>
              <span>/</span>
              {titleOf[tool]}
            </div>
            <div className="page-heading">
              <Mark id={tool} />
              <div>
                <h1>{titleOf[tool]}</h1>
                <p>
                  {tool !== 'diff'
                    ? catalog[tool].example
                    : '文件只在本机处理。需分享只读结果时，请在主站重新对比。'}
                </p>
              </div>
            </div>
            {isImageMode(tool) ? (
              <Pictures
                mode={tool}
                onMode={(id) => {
                  location.hash = id
                }}
              />
            ) : tool === 'diff' ? (
              <Compare />
            ) : (
              <Mask />
            )}
          </>
        ) : (
          <Home />
        )}
      </main>
      <footer className="wrap footer">
        <div className="row">
          <a href={github}>GitHub</a>
          <a href={github + '/issues/new/choose'} target="_blank" rel="noreferrer">
            公开反馈
          </a>
          <a href="./licenses.txt" target="_blank" rel="noreferrer">
            开源许可
          </a>
        </div>
        <Copy
          value={location.origin + location.pathname + (tool ? '#' + tool : '')}
          className="link-button"
          label="复制本页地址"
        />
      </footer>
    </>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
