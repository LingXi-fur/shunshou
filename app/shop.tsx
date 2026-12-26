'use client'
import {
  useEffect,
  useState,
  useSyncExternalStore,
  lazy,
  Suspense,
  Component,
  type ReactNode,
} from 'react'
import {
  Search,
  ListChecks,
  Shuffle,
  Wallet,
  Minimize2,
  GalleryVerticalEnd,
  FileImage,
  History,
  MessageSquarePlus,
  ScanEye,
  CalendarRange,
  PanelsTopLeft,
  Files,
  PackageOpen,
  Vote,
  ShieldCheck,
  Trash2,
  Layers3,
  CirclePlay,
  Share2,
} from 'lucide-react'
import { catalog, github } from '@/lib/catalog'
import { titleOf, tools, roomName, type Screen, type Tool } from '@/lib/common'
import { dateTime, feedbackLink, forget, recent, urlFor, currentKey, type Visit } from '@/lib/client'
import { Copy, Modal, Spinner, useBrowserReady } from './ui'
import { InfoPage } from './support'
import { isImageMode } from '@/lib/image-plan'
const Organize = lazy(() => import('./organize'))
const Split = lazy(() => import('./split'))
const Pictures = lazy(() => import('./pictures'))
const Demo = lazy(() => import('./demo'))
const Promote = lazy(() => import('./share'))
const Room = lazy(() => import('./room'))
const Mask = lazy(() => import('./mask'))
const Compare = lazy(() => import('./compare'))
const Pick = lazy(() => import('./pick'))
const Schedule = lazy(() => import('./time'))
const Collect = lazy(() => import('./collect'))
const Desk = lazy(() => import('./desk'))
const icons = {
  roster: ListChecks,
  groups: Shuffle,
  split: Wallet,
  compress: Minimize2,
  stitch: GalleryVerticalEnd,
  pdf: FileImage,
  diff: Files,
  pick: Vote,
  mask: ScanEye,
  time: CalendarRange,
  collect: PackageOpen,
  desk: PanelsTopLeft,
}
const order: Tool[] = [
  'roster',
  'groups',
  'split',
  'compress',
  'stitch',
  'pdf',
  'diff',
  'pick',
  'mask',
  'time',
  'collect',
  'desk',
]
const filters: [string, Tool[]][] = [
  ['全部', order],
  ['图片文档', ['compress', 'stitch', 'pdf', 'diff', 'mask']],
  ['名单分账', ['roster', 'groups', 'split']],
  ['多人协作', ['pick', 'time', 'collect', 'desk']],
]
const terms: Record<Tool, string> = {
  roster: '对名单 查重 名册 未交 谁没交 统计 匹配 excel csv 作业',
  groups: '随机 抽奖 组队 挑人 点名 分队 摇号',
  split: 'aa 记账 算账 平摊 费用 饭钱 账单 聚餐 报销',
  compress: '缩小 压缩 改尺寸 jpg png webp 报名照',
  stitch: '长截图 合并图片 拼图 图片拼接',
  pdf: '文档 作业 图片合并',
  diff: '找不同 对照 文本 docx pdf 修订 比较 差异',
  mask: '隐私 遮挡 二维码 条码 电话 号码 马赛克',
  pick: '帮我选 选择困难 二选一 盲投 投票',
  time: '日程 排期 时间表 投票 会议',
  collect: '作业 收集箱 上传 缺交 交文件 收图',
  desk: '聊天室 留言 临时传文件 便签 待办 白板 剪贴板',
}
const apps = {
  split: Split,
  diff: Compare,
  pick: Pick,
  mask: Mask,
  time: Schedule,
  collect: Collect,
  desk: Desk,
}
function SlowLoad() {
  const [slow, set] = useState(false)
  useEffect(() => {
    const id = setTimeout(() => set(true), 9000)
    return () => clearTimeout(id)
  }, [])
  return (
    <div className="panel empty">
      <Spinner />
      {slow && (
        <>
          <p>加载时间比平时长，请检查网络或重新加载。</p>
          <button className="btn" onClick={() => location.reload()}>
            重新加载
          </button>
        </>
      )}
    </div>
  )
}
class ToolBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    return this.state.failed ? (
      <div className="panel empty">
        <h2>工具未能打开</h2>
        <p>请检查网络后再试，或返回首页选择其他工具。</p>
        <button className="btn" onClick={() => location.reload()}>
          重新加载
        </button>
      </div>
    ) : (
      this.props.children
    )
  }
}
function Mark({ id }: { id: Tool }) {
  const Icon = icons[id]
  return (
    <span className={'mark ' + catalog[id].hue}>
      <Icon size={29} strokeWidth={1.95} />
    </span>
  )
}
function Hub() {
  const ready = useBrowserReady()
  const [category, choose] = useState(0)
  const [query, search] = useState('')
  const q = query.trim().normalize('NFKC').toLowerCase()
  const filtered = filters[category][1].filter((key) =>
    [titleOf[key], catalog[key].desc, catalog[key].tag, catalog[key].en, terms[key]]
      .join(' ')
      .toLowerCase()
      .includes(q),
  )
  return (
    <>
      <section className="hero">
        <div className="hero-copy">
          <div className="wordmark">
            <span /> SHUNSHOU STORE
          </div>
          <h1>
            今天想<span>搞定</span>什么？
          </h1>
          <p>打开就能用，无需注册。也可以和朋友一起用。</p>
        </div>
        <img src="/shop.svg" width="508" height="240" alt="" fetchPriority="high" />
      </section>
      <div className="row between shelf-head">
        <h2>全部工具</h2>
        <div className="shelf-links">
          <a className="text-link small" href="/try">
            <CirclePlay />
            试用示例
          </a>
          <a className="text-link small" href="/share">
            <Share2 />
            分享
          </a>
          <a className="text-link muted small shelf-privacy" href="/privacy">
            <ShieldCheck />
            使用与隐私
          </a>
        </div>
      </div>
      <div className="shelf-filters">
        <div className="tool-categories" role="group" aria-label="工具分类">
          {filters.map(([label], i) => (
            <button
              key={label}
              disabled={!ready}
              aria-pressed={category === i}
              onClick={() => {
                choose(i)
                search('')
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <label className="people-search">
          <Search size={17} />
          <input
            type="search"
            disabled={!ready}
            placeholder="搜索工具或用途"
            aria-label="搜索工具或用途"
            value={query}
            onChange={(e) => {
              search(e.target.value)
              choose(0)
            }}
          />
        </label>
      </div>
      {!filtered.length && (
        <div className="panel empty">
          <b>没有找到对应的工具</b>
          <button
            className="text-link"
            onClick={() => {
              search('')
              choose(0)
            }}
          >
            查看全部工具
          </button>
        </div>
      )}
      <div className="shelf">
        {filtered.map((key) => {
          const item = catalog[key]
          return (
            <a
              className={'product ' + item.hue}
              key={key}
              href={'/' + key}
              data-filter={filters.findIndex(([, list], i) => i > 0 && list.includes(key))}
              data-terms={terms[key] + ' ' + item.en}
            >
              <div className="row between">
                <Mark id={key} />
                <span className="product-tag">{item.tag}</span>
              </div>
              <h3>{titleOf[key]}</h3>
              <p>{item.desc}</p>
            </a>
          )
        })}
      </div>
    </>
  )
}
export function HistoryList({ close }: { close: () => void }) {
  const [visits, set] = useState<Visit[]>(() => recent())
  return (
    <Modal title="最近使用" close={close}>
      <p className="small muted">
        此浏览器最多记住 20 个有效房间。移除记录不会解散房间，请先保存管理链接。
      </p>
      {!visits.length && (
        <div className="empty">
          <History />
          <b>还没有访问过房间</b>
          <span>创建或加入房间后，可以在这里找回。</span>
        </div>
      )}
      {visits.map((v) => (
        <div className="history-item" key={v.key}>
          <a href={urlFor(v.kind, v.key)} onClick={close}>
            <b>{v.title}</b>
            <span className="muted small">
              {roomName[v.kind]} · {v.admin ? '管理' : '参与'} · {dateTime(v.expires)} 到期
            </span>
          </a>
          <button
            className="icon"
            aria-label={'从记录移除 ' + v.title}
            onClick={() => {
              forget(v.key)
              set(recent())
            }}
          >
            <Trash2 />
          </button>
        </div>
      ))}
    </Modal>
  )
}
function watchRoom(onChange: () => void) {
  window.addEventListener('hashchange', onChange)
  return () => window.removeEventListener('hashchange', onChange)
}
export default function Shop({ page }: { page: Screen }) {
  const [tool, select] = useState<Tool | null>(tools.includes(page as Tool) ? (page as Tool) : null)
  const [list, setList] = useState(false)
  const access = useSyncExternalStore<string | null>(watchRoom, currentKey, () => null)
  const here = access === null ? '' : location.origin + (tool ? '/' + tool : '/')
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [access, tool])
  const newPage =
    tool === 'roster' || tool === 'groups' || tool === 'split'
      ? { target: '_blank', rel: 'noreferrer' }
      : {}
  const App = tool && !isImageMode(tool) && tool !== 'roster' && tool !== 'groups' ? apps[tool] : null
  return (
    <>
      <header className="navbar">
        <div className="wrap nav-inner">
          <a className="brand" href="/">
            <img src="/favicon.svg" alt="" width="38" height="38" />
            顺手铺
          </a>
          <nav aria-label="全站导航">
            <button className="link-button" onClick={() => setList(true)}>
              <History />
              最近使用
            </button>
            <a
              href={github}
              target="_blank"
              rel="noreferrer"
              className="source"
              aria-label="GitHub 仓库"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
                <path d="M12 1a11 11 0 0 0-3.48 21.44c.55.1.75-.24.75-.53v-2.1c-3.06.66-3.71-1.3-3.71-1.3-.5-1.27-1.22-1.6-1.22-1.6-1-.68.08-.67.08-.67 1.11.08 1.69 1.14 1.69 1.14.98 1.68 2.58 1.2 3.21.92.1-.71.39-1.2.7-1.47-2.44-.27-5.01-1.22-5.01-5.43 0-1.2.43-2.18 1.14-2.95-.11-.28-.49-1.4.11-2.91 0 0 .93-.29 3.03 1.13a10.6 10.6 0 0 1 5.51 0c2.1-1.42 3.02-1.13 3.02-1.13.6 1.51.22 2.63.11 2.91.72.77 1.14 1.75 1.14 2.95 0 4.23-2.57 5.15-5.02 5.43.4.34.75 1.01.75 2.04v3.04c0 .29.2.64.76.53A11 11 0 0 0 12 1Z" />
              </svg>
              GitHub
            </a>
            <a className="nav-feedback" href={feedbackLink(tool || 'home')} {...newPage}>
              <MessageSquarePlus />
              反馈
            </a>
          </nav>
        </div>
      </header>
      <main className={'wrap ' + (page === 'home' ? 'home' : 'inside')}>
        {page === 'home' ? (
          <Hub />
        ) : tool ? (
          <>
            <div className="breadcrumbs">
              <a href="/">
                <Layers3 />
                全部工具
              </a>
              <span>/</span>
              <a href={'/' + tool}>{titleOf[tool]}</a>
              {access === '' && (
                <a
                  className="text-link demo-entry"
                  target="_blank"
                  rel="noreferrer"
                  href={'/try?tool=' + tool}
                >
                  <CirclePlay />
                  试用示例
                </a>
              )}
            </div>
            <ToolBoundary>
              <Suspense fallback={<SlowLoad />}>
                {access === null ? (
                  <SlowLoad />
                ) : access ? (
                  <Room access={access} key={access} tool={tool} />
                ) : (
                  <>
                    <div className="page-heading">
                      <Mark id={tool} />
                      <div>
                        <h1>{titleOf[tool]}</h1>
                        <p>{catalog[tool].example}</p>
                      </div>
                    </div>
                    {tool === 'roster' || tool === 'groups' ? (
                      <Organize
                        mode={tool}
                        onMode={(next) => {
                          window.history.replaceState(window.history.state, '', '/' + next)
                          document.title = titleOf[next] + ' · 顺手铺'
                          select(next)
                        }}
                      />
                    ) : isImageMode(tool) ? (
                      <Pictures
                        mode={tool}
                        onMode={(next) => {
                          window.history.replaceState(window.history.state, '', '/' + next)
                          document.title = titleOf[next] + ' · 顺手铺'
                          select(next)
                        }}
                      />
                    ) : App ? (
                      <App />
                    ) : null}
                  </>
                )}
              </Suspense>
            </ToolBoundary>
          </>
        ) : page === 'try' || page === 'share' ? (
          <ToolBoundary>
            <div className="breadcrumbs">
              <a href="/">
                <Layers3 />
                全部工具
              </a>
              <span>/</span>
              {titleOf[page]}
            </div>
            <Suspense fallback={<SlowLoad />}>
              {access === null ? <SlowLoad /> : page === 'try' ? <Demo /> : <Promote />}
            </Suspense>
          </ToolBoundary>
        ) : (
          <InfoPage page={page} />
        )}
      </main>
      <footer className="wrap footer">
        <div className="row">
          <span>顺手铺</span>
          <span className="dot">·</span>
          <a href="/privacy" {...newPage}>
            使用与隐私
          </a>
          <a href={github} target="_blank" rel="noreferrer">
            GitHub
          </a>
        </div>
        <div className="row">
          {here && tool && <Copy value={here} className="link-button" label="复制工具地址" />}
          {page !== 'inbox' && page !== 'share' && (
            <a {...newPage} href={tool ? '/share?tool=' + tool : '/share'}>
              分享顺手铺
            </a>
          )}
          <a href={feedbackLink(tool || 'home')} {...newPage}>
            意见反馈
          </a>
        </div>
      </footer>
      {list && <HistoryList close={() => setList(false)} />}
    </>
  )
}
