'use client'
import { useEffect, useRef, useState, type PointerEvent } from 'react'
import {
  Download,
  Copy,
  Eye,
  EyeOff,
  ImagePlus,
  ScanLine,
  ScanQrCode,
  Undo2,
  Trash2,
  X,
  Check,
  ShieldCheck,
} from 'lucide-react'
import { openReader, scanCodes } from '@/lib/local-scan'
import { canvasOf, fault, save, zip } from '@/lib/client'
import { safeName } from '@/lib/common'
import { bounds, type Box } from '@/lib/privacy'
import { Notice, Spinner } from './ui'

type Page = { file: string; image: HTMLCanvasElement; boxes: Box[]; reviewed: boolean }
function flatten(page: Page, hidden = false) {
  const out = document.createElement('canvas')
  out.width = page.image.width
  out.height = page.image.height
  const ctx = out.getContext('2d')!
  ctx.drawImage(page.image, 0, 0)
  if (!hidden)
    for (const b of page.boxes) {
      ctx.fillStyle = '#192341'
      ctx.fillRect(b.x, b.y, b.w, b.h)
      if (b.alias && b.h > 10 && b.w > 18) {
        ctx.save()
        ctx.beginPath()
        ctx.rect(b.x, b.y, b.w, b.h)
        ctx.clip()
        ctx.font = '600 ' + Math.max(10, Math.min(90, Math.floor(b.h * 0.65))) + 'px sans-serif'
        ctx.fillStyle = '#fff'
        ctx.textBaseline = 'middle'
        ctx.textAlign = 'center'
        ctx.fillText(b.alias, b.x + b.w / 2, b.y + b.h / 2, b.w - 6)
        ctx.restore()
      }
    }
  return out
}
function Canvas({
  page,
  reveal,
  add,
  locked,
  zoom,
}: {
  page: Page
  reveal: boolean
  add: (b: Box) => void
  locked: boolean
  zoom: boolean
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  const start = useRef<[number, number, number] | null>(null)
  const [draft, set] = useState<Box | null>(null)
  const { width: w, height: h } = page.image
  useEffect(() => {
    const canvas = ref.current!
    canvas.width = w
    canvas.height = h
    const img = flatten(page, reveal)
    const ctx = canvas.getContext('2d')!
    ctx.drawImage(img, 0, 0)
  }, [page, reveal, w, h])
  function xy(e: PointerEvent<HTMLCanvasElement>) {
    const r = e.currentTarget.getBoundingClientRect()
    return [((e.clientX - r.left) / r.width) * w, ((e.clientY - r.top) / r.height) * h] as const
  }
  function box(e: PointerEvent<HTMLCanvasElement>) {
    if (!start.current || e.pointerId !== start.current[2]) return null
    const [x, y] = xy(e),
      [x0, y0] = start.current
    return bounds(
      Math.min(x, x0),
      Math.min(y, y0),
      Math.abs(x - x0),
      Math.abs(y - y0),
      w,
      h,
      '手动遮盖',
      1,
    )
  }
  return (
    <div className="redaction" style={{ width: zoom ? w : undefined, maxWidth: zoom ? 'none' : w }}>
      <canvas
        ref={ref}
        aria-label="截图，拖动可增加遮盖区域"
        onPointerDown={(e) => {
          if (locked || reveal || e.button !== 0 || start.current) return
          const [x, y] = xy(e)
          start.current = [x, y, e.pointerId]
          e.currentTarget.setPointerCapture(e.pointerId)
        }}
        onPointerMove={(e) => {
          if (start.current) set(box(e))
        }}
        onPointerCancel={() => {
          start.current = null
          set(null)
        }}
        onPointerUp={(e) => {
          const rect = box(e)
          start.current = null
          set(null)
          if (rect && rect.w > 4 && rect.h > 4) add(rect)
        }}
      />
      {draft && (
        <span
          className="draft-box"
          style={{
            left: (draft.x * 100) / w + '%',
            top: (draft.y * 100) / h + '%',
            width: (draft.w * 100) / w + '%',
            height: (draft.h * 100) / h + '%',
          }}
        />
      )}
    </div>
  )
}
function filename(page: Page) {
  return (safeName(page.file).replace(/\.[^.]*$/, '') || '截图') + '-已遮盖.png'
}
function flattenedBlob(page: Page) {
  return new Promise<Blob>((resolve, reject) =>
    flatten(page).toBlob((v) => (v ? resolve(v) : reject(new Error('这张图片无法导出。'))), 'image/png'),
  )
}
export default function Mask({ example }: { example?: HTMLCanvasElement } = {}) {
  const [pages, pagesSet] = useState<Page[]>(() =>
      example ? [{ file: '练习联系卡.png', image: example, boxes: [], reviewed: false }] : [],
    ),
    [index, setIndex] = useState(0)
  const [err, error] = useState(''),
    [info, notify] = useState(''),
    [busy, loading] = useState('')
  const [alias, write] = useState(''),
    [peek, reveal] = useState(false),
    [zoom, enlarge] = useState(false)
  const [copyResult, setCopyResult] = useState<{ page: Page; ok: boolean } | null>(null)
  const [group, all] = useState(false)
  const [pan, setPan] = useState(false)
  const active = pages[index]
  const scanTask = useRef<AbortController | null>(null)
  const [scanning, setScanning] = useState(false)
  useEffect(() => () => scanTask.current?.abort(), [])
  function stopScan(reason: 'timeout' | 'cancel') {
    const task = scanTask.current
    if (!task) return
    scanTask.current = null
    task.abort()
    setScanning(false)
    loading('')
    if (reason === 'timeout') error('识别超时。已保留现有遮盖，可手动画框或重新识别。')
    else notify('已停止识别，现有遮盖已保留。请手动画框并逐张核对。')
  }
  function select(i: number) {
    setCopyResult(null)
    reveal(false)
    enlarge(false)
    setPan(false)
    setIndex(i)
  }
  useEffect(() => {
    const paste = (e: ClipboardEvent) => {
      const files = Array.from(e.clipboardData?.files || []).filter((f) => f.type.startsWith('image/'))
      if (files.length && !busy) void take(files)
    }
    window.addEventListener('paste', paste)
    return () => window.removeEventListener('paste', paste)
  })
  function update(list: Box[], reviewed = false) {
    pagesSet((prev) => prev.map((p, i) => (i === index ? { ...p, boxes: list, reviewed } : p)))
    reveal(false)
  }
  async function take(files: File[]) {
    if (!files.length || busy) return
    loading('读取图片')
    error('')
    notify('')
    try {
      if (files.length + pages.length > 8) throw new Error('一批最多 8 张，请先导出并移除之前的截图。')
      const prev = pages.slice()
      let total = prev.reduce((a, p) => a + p.image.width * p.image.height, 0)
      for (const file of files) {
        const image = await canvasOf(file, 4096)
        total += image.width * image.height
        if (total > 18000000) throw new Error('这批图片超过 1800 万像素，请减少一次导入的数量。')
        prev.push({ file: file.name, image, boxes: [], reviewed: false })
      }
      pagesSet(prev)
      select(pages.length)
      reveal(false)
      all(prev.length > 1)
    } catch (e) {
      error(fault(e))
    } finally {
      loading('')
    }
  }
  async function scan(codesOnly = false) {
    if (busy || scanTask.current) return
    const task = new AbortController()
    scanTask.current = task
    const { signal } = task
    setScanning(true)
    error('')
    notify('')
    reveal(false)
    setPan(false)
    let hits = 0
    const targets = pages.map((page, i) => ({ page, i })).filter(({ i }) => group || i === index)
    function addCandidates(i: number, boxes: Box[]) {
      if (signal.aborted) return
      hits += boxes.length
      // Never remove a previous mask if a retry is incomplete or returns fewer results.
      pagesSet((old) =>
        old.map((p, j) => {
          if (j !== i) return p
          const merged = p.boxes.slice()
          for (const b of boxes) {
            const label = '识别 · ' + b.label
            if (
              !merged.some(
                (q) => q.label === label && q.x === b.x && q.y === b.y && q.w === b.w && q.h === b.h,
              )
            )
              merged.push({ ...b, label })
          }
          return { ...p, boxes: merged, reviewed: false }
        }),
      )
    }
    const timer = setTimeout(() => {
      if (scanTask.current === task) stopScan('timeout')
    }, 150000)
    signal.addEventListener('abort', () => clearTimeout(timer), { once: true })
    try {
      for (const [n, { page, i }] of targets.entries()) {
        signal.throwIfAborted()
        loading('检测二维码与条码 ' + (n + 1) + ' / ' + targets.length)
        // Give the Stop button a chance to run between synchronous QR scans.
        await new Promise((resolve) => setTimeout(resolve, 0))
        signal.throwIfAborted()
        addCandidates(i, await scanCodes(page.image, signal))
      }
      if (!codesOnly) {
        let current = ''
        try {
          const read = await openReader(signal, (label) => {
            if (!signal.aborted) loading(current + label)
          })
          for (const [n, { page, i }] of targets.entries()) {
            signal.throwIfAborted()
            current = n + 1 + ' / ' + targets.length + ' · '
            loading(current + '文字识别中…')
            addCandidates(i, await read(page.image))
          }
        } catch {
          if (signal.aborted) return
          error('部分文字识别失败。已保留二维码、条码和现有遮盖，请手动画框或重试。')
        }
      }
      if (!signal.aborted)
        notify(
          (codesOnly ? '只查了二维码和条码，未检查文字。' : '') +
            '本次找到 ' +
            hits +
            ' 个候选区域。请逐张核对，漏掉的信息请手动画框。',
        )
    } catch {
      if (!signal.aborted) error('自动识别中断，已保留现有遮盖。可以手动画框或重试。')
    } finally {
      if (scanTask.current === task && !signal.aborted) {
        scanTask.current = null
        task.abort()
        setScanning(false)
        loading('')
      }
    }
  }
  function preset(type: string) {
    const act = (p: Page, i: number) => {
      if (!group && i !== index) return p
      const w = p.image.width,
        h = p.image.height
      const b =
        type === '顶栏'
          ? bounds(0, 0, w, Math.min(h * 0.23, w * 0.13), w, h, type)
          : bounds(type === '左列' ? 0 : w * 0.82, 0, w * 0.18, h, w, h, type)
      return { ...p, reviewed: false, boxes: [...p.boxes.filter((b) => b.label !== type), b] }
    }
    pagesSet((old) => old.map(act))
    reveal(false)
  }
  const canExport = !!active?.reviewed && !peek && !busy && !!active.boxes.length
  async function copyMasked() {
    if (!canExport) return
    setCopyResult(null)
    loading('正在复制打码图…')
    try {
      if (!navigator.clipboard?.write || typeof ClipboardItem === 'undefined')
        throw new Error('Clipboard unavailable')
      // Start the write in the gesture handler, with a promise for the flattened PNG only.
      const png = flattenedBlob(active)
      void png.catch(() => {})
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })])
      setCopyResult({ page: active, ok: true })
    } catch {
      setCopyResult({ page: active, ok: false })
    } finally {
      loading('')
    }
  }
  async function exportImages(many = false) {
    error('')
    loading('正在导出…')
    try {
      if (!many) save(await flattenedBlob(active), filename(active))
      else {
        const files = []
        for (const p of pages) files.push({ blob: await flattenedBlob(p), name: filename(p) })
        await zip(files, '打码截图')
      }
    } catch (e) {
      error(fault(e))
    } finally {
      loading('')
    }
  }
  const picker = (
    <label
      className={'upload ' + (active ? 'btn' : 'dropzone big')}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault()
        void take(Array.from(e.dataTransfer.files))
      }}
    >
      <ImagePlus />
      {active ? (
        '添加截图'
      ) : (
        <>
          <b>选择截图、拖放或直接粘贴</b>
          <span>JPG、PNG、WebP · 一次最多 8 张</span>
        </>
      )}
      <input
        disabled={!!busy}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        multiple
        onChange={(e) => {
          void take(Array.from(e.target.files || []))
          e.target.value = ''
        }}
      />
    </label>
  )
  return (
    <div className="stack">
      <div className="panel stack">
        <div className="row between">
          <span className="tag muted small">
            <ShieldCheck size={17} />
            截图不上传，输出为扁平 PNG
          </span>
          {active && picker}
        </div>
        {!active && picker}
        <p className="small muted">
          可辅助检查号码、邮箱、地址、二维码及条码。头像、昵称和浏览器标签页请特别核对。长边超过 4096
          像素时会缩小，透明背景转为白色。
        </p>
        {active && (
          <>
            <div className="row">
              {pages.map((p, i) => (
                <button
                  key={i}
                  disabled={!!busy}
                  className="chip"
                  aria-pressed={index === i}
                  onClick={() => select(i)}
                >
                  {p.reviewed && <Check size={16} />}第 {i + 1} 张 · {p.boxes.length} 框
                </button>
              ))}
              <button
                className="icon"
                disabled={!!busy}
                aria-label="移除当前截图"
                onClick={() => {
                  pagesSet((v) => v.filter((_, i) => i !== index))
                  select(Math.max(0, index - 1))
                  reveal(false)
                  notify('')
                  all(false)
                }}
              >
                <Trash2 />
              </button>
            </div>
            <div className="actions">
              {scanning ? (
                <>
                  <button className="btn primary" onClick={() => stopScan('cancel')}>
                    <X /> 停止识别
                  </button>
                  <Spinner>{busy}</Spinner>
                </>
              ) : (
                <>
                  <button className="btn primary" onClick={() => scan()} disabled={!!busy}>
                    <ScanLine /> 本地自动识别
                  </button>
                  <button className="btn" onClick={() => scan(true)} disabled={!!busy}>
                    <ScanQrCode /> 只查二维码和条码
                  </button>
                </>
              )}
              {pages.length > 1 && (
                <label className="check">
                  <input
                    type="checkbox"
                    disabled={!!busy}
                    checked={group}
                    onChange={(e) => all(e.target.checked)}
                  />
                  识别与整列遮盖应用到所有图
                </label>
              )}
              <button
                className="btn"
                disabled={!!busy}
                aria-pressed={peek}
                onClick={() => reveal(!peek)}
              >
                {peek ? <EyeOff /> : <Eye />}
                {peek ? '返回遮盖预览' : '查看原图'}
              </button>
              <button className="btn" aria-pressed={zoom} onClick={() => enlarge(!zoom)}>
                {zoom ? '适应宽度' : '原大查看'}
              </button>
              <button className="btn mobile-pan" aria-pressed={pan} onClick={() => setPan(!pan)}>
                {pan ? '恢复画框' : '滑动查看'}
              </button>
            </div>
          </>
        )}
        {busy && !scanning ? (
          <Spinner>{busy}</Spinner>
        ) : active && !busy && !info && !err ? (
          <p className="small muted">
            首次识别文字约需加载 9 MB。只查二维码和条码、手动画框均无需文字模型。
          </p>
        ) : null}
        <Notice bad>{err}</Notice>
        <Notice>{info}</Notice>
        {!active && !err && (
          <Notice>
            首次自动识别将加载本地运行的文字模型。手动遮盖无需加载模型，识别结果可能有遗漏。
          </Notice>
        )}
      </div>
      {active && (
        <div className="mask-layout">
          <section className="panel stack">
            <div className="row between">
              <b>{active.file}</b>
              <span className="muted small">
                {active.image.width} × {active.image.height}
              </span>
            </div>
            <p className="small muted">
              {scanning
                ? '识别中。停止后可继续手动画框，已经添加的遮盖会保留。'
                : peek
                  ? '正在查看原图，返回预览后可以修改。'
                  : pan
                    ? '可上下滑动长图，点「恢复画框」继续编辑。'
                    : '在图上拖动画框。要替换昵称，可先填好替代文字。'}
            </p>
            <div className={pan ? 'canvas-holder pan-enabled' : 'canvas-holder'}>
              <Canvas
                key={[index, pages.length, !!busy, pan, peek, active.boxes.length].join('-')}
                page={active}
                reveal={peek}
                locked={!!busy || pan}
                zoom={zoom}
                add={(b) => update([...active.boxes, { ...b, alias: alias.trim() }])}
              />
            </div>
          </section>
          <section className="panel stack">
            <div className="row between">
              <h2>遮盖区域</h2>
              <button
                className="text-link small"
                disabled={!!busy || !active.boxes.length}
                onClick={() => update(active.boxes.slice(0, -1))}
              >
                <Undo2 />
                撤销
              </button>
            </div>
            <div className="row">
              {['顶栏', '左列', '右列'].map((label) => (
                <button key={label} className="chip" disabled={!!busy} onClick={() => preset(label)}>
                  遮{label}
                </button>
              ))}
            </div>
            <label className="field">
              手动画框的替代文字
              <input
                value={alias}
                maxLength={24}
                onChange={(e) => write(e.target.value)}
                placeholder="选填，例如「朋友 A」"
              />
            </label>
            <div className="mask-list">
              {!active.boxes.length && <p className="small muted">尚未添加任何遮盖。</p>}
              {active.boxes.map((b, i) => (
                <div key={i} className="row between small">
                  <span className="grow">
                    {i + 1}. {b.label}
                    {b.alias ? ' · ' + b.alias : ''}
                  </span>
                  <button
                    className="icon"
                    aria-label={'移除遮盖 ' + (i + 1)}
                    disabled={!!busy}
                    onClick={() => update(active.boxes.filter((_, j) => j !== i))}
                  >
                    <X />
                  </button>
                </div>
              ))}
            </div>
            <label className="check">
              <input
                type="checkbox"
                disabled={!!busy || peek}
                checked={active.reviewed}
                onChange={(e) => update(active.boxes, e.target.checked)}
              />
              已检查这张图的遮盖范围
            </label>
            <button className="btn primary" onClick={() => exportImages()} disabled={!canExport}>
              <Download />
              导出这一张
            </button>
            <button className="btn" onClick={copyMasked} disabled={!canExport}>
              <Copy />
              复制打码图
            </button>
            {copyResult?.page === active && !peek && (
              <Notice bad={!copyResult.ok}>
                {copyResult.ok
                  ? '已复制打码图，可直接粘贴。'
                  : '浏览器未能复制图片，请点「导出这一张」保存后再发送。'}
              </Notice>
            )}
            {pages.length > 1 && (
              <button
                className="btn"
                onClick={() => exportImages(true)}
                disabled={!!busy || peek || pages.some((p) => !p.boxes.length || !p.reviewed)}
              >
                打包全部 · 已核对 {pages.filter((p) => p.reviewed && p.boxes.length).length} /{' '}
                {pages.length}
              </button>
            )}
          </section>
        </div>
      )}
    </div>
  )
}
