'use client'
import { useState, useEffect, useRef, useCallback } from 'react'
import { CheckCircle2, MessageSquarePlus, MailOpen, RefreshCw, Download, Trash2 } from 'lucide-react'
import { titleOf, tools, HEX, type Note, type Screen, type Tool } from '@/lib/common'
import { categories, filterNotes, feedbackCsv, feedbackJson, type PageCursor } from '@/lib/inbox'
import { github } from '@/lib/catalog'
import { dateTime, fault, request, save } from '@/lib/client'
import { Confirm, Notice, Spinner } from './ui'
function Feedback() {
  // Let the browser own the field so a message typed before hydration survives the first render.
  const input = useRef<HTMLTextAreaElement>(null)
  const [ready, setReady] = useState(false)
  const [category, cat] = useState('遇到问题'),
    [tool, setTool] = useState<Screen>('home')
  const [text, setText] = useState(''),
    [busy, setBusy] = useState(false),
    [err, setErr] = useState(''),
    [sent, setSent] = useState('')
  const connect = useCallback((node: HTMLTextAreaElement | null) => {
    input.current = node
    if (!node) return
    const initial = new URLSearchParams(location.search).get('tool') as Tool
    if (tools.includes(initial)) setTool(initial)
    setText(node.value)
    setReady(true)
  }, [])
  return (
    <div className="narrow stack">
      <div className="page-heading">
        <span className="mark blue">
          <MessageSquarePlus />
        </span>
        <div>
          <h1>意见反馈</h1>
          <p>哪一步卡住了？或者，你还想添个什么工具？</p>
        </div>
      </div>
      {sent ? (
        <div className="panel stack">
          <div className="row">
            <CheckCircle2 />
            <h2>收到，谢谢你！</h2>
          </div>
          <p>反馈编号 {sent}。这条反馈仅在站内收件箱中展示。</p>
          <div className="actions">
            <a className="btn primary" href={tool === 'home' ? '/' : '/' + tool}>
              返回{titleOf[tool]}
            </a>
            <button
              className="btn"
              onClick={() => {
                setText('')
                setSent('')
              }}
            >
              再写一条
            </button>
          </div>
        </div>
      ) : (
        <form
          className="panel stack"
          onSubmit={async (e) => {
            e.preventDefault()
            const message = input.current?.value.trim()
            if (!ready || !message || busy) return
            setErr('')
            setBusy(true)
            try {
              const r = await request<{ id: string }>({
                op: 'feedback',
                data: { category, tool, message },
              })
              setSent(r.id)
            } catch (e) {
              setErr(fault(e))
            } finally {
              setBusy(false)
            }
          }}
        >
          <div className="two">
            <label className="field">
              使用的工具
              <select
                disabled={!ready || busy}
                value={tool}
                onChange={(e) => setTool(e.target.value as Screen)}
              >
                {['home', ...tools].map((id) => (
                  <option value={id} key={id}>
                    {titleOf[id as Screen]}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              反馈类型
              <select disabled={!ready || busy} value={category} onChange={(e) => cat(e.target.value)}>
                {categories.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </label>
          </div>
          <label className="field">
            具体内容
            <textarea
              rows={6}
              maxLength={1200}
              placeholder={
                category === '内容举报'
                  ? '请写明房间编号和问题。请勿粘贴管理链接。'
                  : '比如，手机上选了两张照片，第二张没有显示…'
              }
              ref={connect}
              readOnly={busy}
              onInput={(e) => setText(e.currentTarget.value)}
              required
            />
          </label>
          <div className="row between small muted">
            <span>请勿提交个人隐私、验证码或房间链接。</span>
            <span>{ready ? text.length + ' / 1200' : '正在加载，可先填写'}</span>
          </div>
          <p className="small">
            仅发送以上表单内容，不附加文件、截图或当前房间。仅站点管理者可读，保留 90 天。
          </p>
          <Notice bad>{err}</Notice>
          <button type="submit" className="btn primary" disabled={!ready || !text.trim() || busy}>
            {busy ? <Spinner>正在发送</Spinner> : '提交反馈'}
          </button>
        </form>
      )}
      <p className="muted small">
        希望公开讨论？可以{' '}
        <a href={github + '/issues/new/choose'} className="text-link" rel="noreferrer" target="_blank">
          在 GitHub 提 Issue
        </a>
        。
      </p>
    </div>
  )
}
function Privacy() {
  return (
    <article className="panel prose narrow">
      <h1>使用与隐私</h1>
      <h2>哪些内容留在设备上？</h2>
      <p>
        名单核对、抽签分组和 AA
        分账只在当前页面处理。选一批文件取名时只读取文件名。关闭或刷新前请导出结果。下载的 CSV、JSON
        和复制的文字可能包含姓名与金额，分享前请检查。账本不会实际转账。
      </p>
      <p>
        图片压缩、拼长图和图片转 PDF
        都在浏览器中完成。复制压图设置链接只会带上格式、尺寸与大小上限。在收集箱使用成品后，需要点击「确认提交」才会上传所选文件。
      </p>
      <p>
        截图打码和版本对比在浏览器中处理。第一次识别会下载本站的文字识别模型。对比结果只有在你点击「生成分享链接」后才会发送所展示的文字或压缩图片。请勿上传或分享机密材料。
      </p>
      <h2>谁能看房间？</h2>
      <p>
        持参与链接的人可以查看房间并按规则参与。管理链接还可停止编辑、重新开放和解散房间，请妥善保管。分享链接可以被再次转发。内容没有端到端加密，服务管理者具有存储维护权限。
      </p>
      <p>
        收集箱的完整名单与全部文件只在管理端提供。参与者可查看和下载自己在该浏览器提交的文件。名单用于匹配，不能证明真实身份。文件未经过病毒扫描，下载前请确认来源。
      </p>
      <h2>匿名与使用记录</h2>
      <p>
        无需注册。每个房间会在浏览器存一份随机标识，用于认出自己的提交。清除浏览器数据、更换设备或使用隐私模式可能丢失身份。投票适合日常选择，不能防止跨设备重复投票。
      </p>
      <p>
        浏览器最多保留 20
        条有效房间记录，可能包含管理链接。公用电脑上请移除记录并清空浏览历史。未设置第三方统计脚本，托管服务仍可能记录常规网络请求。为限制滥用，服务会暂存按时间段生成的网络标识摘要与用量。
      </p>
      <h2>多久会清理？</h2>
      <p>
        到期后接口停止提供内容，后续访问会分批清理过期数据。发起人也可以主动解散房间。收集截止只停止提交，发起人还可以在过期前下载。已保存的副本无法远程撤回。
      </p>
      <h2>有问题怎么联系？</h2>
      <p>
        <a className="text-link" href="/feedback">
          提交站内反馈
        </a>
        。站内反馈不公开，90 天后不再展示并延后清理。公开讨论请前往{' '}
        <a className="text-link" href={github + '/issues'}>
          GitHub Issues
        </a>
        。请勿传播侵权、违法或未经同意的内容。
      </p>
      <a className="btn" href="/">
        回到首页
      </a>
    </article>
  )
}
function Inbox() {
  const secret = useRef('')
  const [notes, setNotes] = useState<Note[]>([])
  const [faultText, err] = useState(''),
    [loading, busy] = useState(false)
  const [removing, setRemoving] = useState(''),
    [before, setBefore] = useState<PageCursor | null>(null)
  const [tool, area] = useState(''),
    [category, kind] = useState(''),
    [query, search] = useState('')
  const matches = filterNotes(notes, tool, category, query)
  const hasFilter = !!(tool || category || query.trim())
  function clear() {
    area('')
    kind('')
    search('')
  }
  function exportFile(format: 'csv' | 'json') {
    if (!matches.length) return
    const content = format === 'csv' ? feedbackCsv(matches, titleOf) : feedbackJson(matches)
    const type = format === 'csv' ? 'text/csv;charset=utf-8' : 'application/json;charset=utf-8'
    save(
      new Blob([content], { type }),
      '顺手铺反馈-' + new Date().toISOString().slice(0, 10) + '-' + matches.length + '条.' + format,
    )
  }
  async function load(item?: string, older?: PageCursor) {
    if (!HEX.test(secret.current)) {
      err('请从私有管理文件打开收件箱。')
      return
    }
    busy(true)
    err('')
    try {
      const res = await request<{ notes: Note[]; more: boolean }>({
        op: item ? 'discard' : 'inbox',
        key: secret.current,
        item,
        data: older,
      })
      if (item) {
        setNotes((old) => old.filter((n) => n.id !== item))
        return
      }
      setNotes((old) => (older ? [...old, ...res.notes] : res.notes))
      const last = res.notes.at(-1)
      setBefore(res.more && last ? { created: last.created, id: last.id } : null)
    } catch (e) {
      err(fault(e))
    } finally {
      busy(false)
    }
  }
  useEffect(() => {
    const key = new URLSearchParams(location.hash.slice(1)).get('owner')
    if (key) {
      secret.current = key
      history.replaceState(history.state, '', location.pathname)
    }
    // Only start one initial read if a strict-mode mount is replayed.
    let active = true
    queueMicrotask(() => {
      if (active) void load()
    })
    return () => {
      active = false
    }
  }, [])
  return (
    <div className="stack medium">
      <div className="row between">
        <h1>反馈收件箱</h1>
        <button className="btn" onClick={() => load()} disabled={loading}>
          <RefreshCw />
          刷新
        </button>
      </div>
      <p className="small muted">保留最近 90 天的反馈。刷新网页后，请从私有管理文件重新进入。</p>
      <Notice bad>{faultText}</Notice>
      {!!notes.length && (
        <section className="panel stack" aria-label="整理反馈">
          <div className="row between">
            <b>当前显示 {matches.length} 条</b>
            <span className="small muted">
              已加载 {notes.length} 条{before ? ' · 还有更早的反馈' : ''}
            </span>
          </div>
          <div className="two">
            <label className="field">
              按工具筛选
              <select value={tool} onChange={(e) => area(e.target.value)}>
                <option value="">全部工具</option>
                {(['home', ...tools] as const).map((v) => (
                  <option key={v} value={v}>
                    {titleOf[v]}（{notes.filter((n) => n.tool === v).length}）
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              按类型筛选
              <select value={category} onChange={(e) => kind(e.target.value)}>
                <option value="">全部类型</option>
                {categories.map((v) => (
                  <option key={v} value={v}>
                    {v}（{notes.filter((n) => n.category === v).length}）
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="flex-input">
            <input
              type="search"
              className="grow"
              aria-label="搜索反馈"
              value={query}
              onChange={(e) => search(e.target.value)}
              placeholder="搜索正文或回执编号"
            />
            <button className="btn" onClick={clear} disabled={!hasFilter}>
              清空筛选
            </button>
          </div>
          <div className="row between">
            <div className="actions">
              <button
                className="btn"
                disabled={!matches.length || loading}
                onClick={() => exportFile('csv')}
              >
                <Download />
                导出 CSV
              </button>
              <button
                className="btn"
                disabled={!matches.length || loading}
                onClick={() => exportFile('json')}
              >
                <Download />
                导出 JSON
              </button>
            </div>
            <span className="small muted">只导出当前显示的内容，请私下保管。</span>
          </div>
        </section>
      )}
      {!matches.length && !loading && !faultText && (
        <div className="panel empty">
          <MailOpen />
          {notes.length ? '已加载的反馈里没有匹配项' : before ? '还有更早的反馈可加载' : '暂时没有反馈'}
        </div>
      )}
      {matches.map((n) => (
        <article key={n.id} className="panel stack">
          <div className="row between">
            <b>
              {titleOf[n.tool]} · {n.category}
            </b>
            <span className="small">{dateTime(n.created)}</span>
          </div>
          <p className="pre">{n.message}</p>
          <div className="row between">
            <span className="muted small">{n.id}</span>
            <button
              className="icon"
              disabled={loading}
              aria-label="删除这条反馈"
              onClick={() => setRemoving(n.id)}
            >
              <Trash2 />
            </button>
          </div>
        </article>
      ))}
      {before && !loading && (
        <button className="btn" onClick={() => load(undefined, before)}>
          更早的反馈
        </button>
      )}
      {loading && <Spinner />}
      {removing && (
        <Confirm
          label="删除反馈"
          detail="删除后无法恢复。"
          close={() => setRemoving('')}
          action={() => load(removing)}
        />
      )}
    </div>
  )
}
export function InfoPage({ page }: { page: Screen }) {
  return (
    <>
      <div className="breadcrumbs">
        <a href="/">顺手铺</a>
        <span>/</span>
        {titleOf[page]}
      </div>
      {page === 'inbox' ? <Inbox /> : page === 'privacy' ? <Privacy /> : <Feedback />}
    </>
  )
}
