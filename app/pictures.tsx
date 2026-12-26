'use client'
import './photos.css'
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import {
  Download,
  FileArchive,
  Eye,
  FileText,
  ShieldCheck,
  ArrowRight,
  CheckCircle2,
} from 'lucide-react'
import { hosted } from '@/lib/catalog'
import { sharingEnabled } from '@/lib/hosting'
import { titleOf, ext, MB } from '@/lib/common'
import { fault, save, zip, feedbackLink } from '@/lib/client'
import {
  inspectImage,
  packPhoto,
  joinPictures,
  makePaper,
  detectSeams,
  type Photo,
  type Made,
} from '@/lib/image-engine'
import {
  compressDefault,
  compressionFrom,
  joinDefault,
  paperDefault,
  imageModes,
  problem,
  arrange,
  maxPictures,
  batchLimit,
  printBytes,
  type Compression,
  type JoinOptions,
  type Paper,
  type ImageMode,
} from '@/lib/image-plan'
import { LocalWebP, nativeWebP } from '@/lib/webp'
import { postcards } from '@/lib/postcards'
import { Notice, Spinner } from './ui'
import { PictureList } from './photo-list'
import { ImagePreview, ResultPreview } from './photo-preview'
import { CompressionSettings, PaperSettings, JoinSettings } from './photo-options'

type Receiver = { initial?: File; limit: number; allowed: string[]; use: (file: File) => void }
type Props = { mode: ImageMode; onMode?: (v: ImageMode) => void; example?: boolean; receiver?: Receiver }
const buttons = { compress: '开始压缩', stitch: '生成长图', pdf: '生成 PDF' }
const settings = { compress: '压缩设置', stitch: '拼接设置', pdf: 'PDF 设置' }
const canJpg = (r: Receiver) => r.allowed.includes('jpg') || r.allowed.includes('jpeg')
function available(r?: Receiver) {
  if (!r) return imageModes
  const join = canJpg(r) || r.allowed.includes('png')
  return imageModes.filter((m) =>
    m === 'pdf' ? r.allowed.includes('pdf') : m === 'stitch' ? join : join || r.allowed.includes('webp'),
  )
}
function defaults(r?: Receiver, example?: boolean): Compression {
  if (r) {
    const format = canJpg(r) ? 'jpg' : r.allowed.includes('png') ? 'png' : 'webp'
    return { ...compressDefault, kb: (r.limit / MB) * 1000, format, edge: 4096 }
  }
  return !example && typeof location !== 'undefined'
    ? compressionFrom(location.search)
    : { ...compressDefault, kb: example ? 100 : compressDefault.kb }
}

export function PrepareFile({ receiver }: { receiver: Receiver }) {
  const [mode, select] = useState<ImageMode>(() => available(receiver)[0])
  return <Pictures mode={mode} onMode={select} receiver={receiver} />
}

export default function Pictures({ mode, onMode, example, receiver }: Props) {
  const [photos, setPhotos] = useState<Photo[]>([])
  const [c, setC] = useState<Compression>(() => defaults(receiver, example))
  const [j, setJ] = useState<JoinOptions>(() =>
    receiver && canJpg(receiver) ? { ...joinDefault, format: 'jpg' } : joinDefault,
  )
  const [p, setP] = useState<Paper>(() =>
    receiver ? { ...paperDefault, kb: (receiver.limit / MB) * 1000 } : paperDefault,
  )
  const [at, focus] = useState(0)
  const [suggest, setSuggest] = useState<number[]>([])
  const [prior, setPrior] = useState<Photo[]>()
  const [error, fail] = useState('')
  const [note, hint] = useState('')
  const [busy, status] = useState('')
  const [results, setResults] = useState<{ mode: ImageMode; files: Made[] }>()
  const [view, show] = useState<Made>()
  const [zipping, setZipping] = useState(false)
  const controller = useRef<AbortController | null>(null)
  const anchor = useRef<HTMLDivElement>(null)
  const files = results?.mode === mode ? results.files : []
  const modes = available(receiver)
  const active = Math.min(at, Math.max(0, photos.length - 1))
  const locked = !!busy || zipping
  const issue =
    problem(mode, c, j, p) ||
    (receiver &&
    ((mode === 'compress' && c.kb * 1000 > receiver.limit) ||
      (mode === 'pdf' && p.kb * 1000 > receiver.limit))
      ? '不能超过本次收集的上限 ' + Math.floor(receiver.limit / 1000) + ' KB。'
      : '')
  let layoutIssue = ''
  if (!issue && mode === 'stitch' && photos.length) {
    try {
      arrange(photos, j)
    } catch (e) {
      layoutIssue = fault(e)
    }
  }
  function clear() {
    setResults(undefined)
    show(undefined)
    fail('')
    hint('')
    setSuggest([])
  }
  function patch(next: Photo[], id = photos[active]?.id, auto = false) {
    clear()
    setPrior(auto ? photos : undefined)
    setPhotos(next)
    const index = next.findIndex((src) => src.id === id)
    focus(index === -1 ? Math.max(0, Math.min(active, next.length - 1)) : index)
  }
  async function run(action: (signal: AbortSignal) => Promise<void>) {
    if (controller.current || zipping) return
    const handle = new AbortController()
    controller.current = handle
    fail('')
    hint('')
    status('正在准备')
    try {
      await action(handle.signal)
    } catch (e) {
      if (!handle.signal.aborted) fail(fault(e))
    } finally {
      if (controller.current === handle) {
        controller.current = null
        status('')
        if (handle.signal.aborted) hint('已取消，未更改原文件。')
      }
    }
  }
  function add(list: File[] | null) {
    if (list && list.length === 0) return
    void run(async (signal) => {
      const chosen = list ?? (await postcards(signal))
      const next = [...photos],
        bad: string[] = []
      let sum = next.reduce((s, v) => s + v.file.size, 0)
      for (const [i, file] of chosen.entries()) {
        if (signal.aborted) return
        if (next.length >= maxPictures) {
          bad.push('最多添加 24 张，剩余 ' + (chosen.length - i) + ' 张未添加。')
          break
        }
        if (sum + file.size > batchLimit) {
          bad.push(file.name + ' 超出合计 120 MB 的限制。')
          continue
        }
        status('读取图片 ' + (i + 1) + ' / ' + chosen.length)
        try {
          next.push(await inspectImage(file, signal))
          sum += file.size
        } catch (e) {
          if (signal.aborted) return
          bad.push(file.name + ' · ' + fault(e))
        }
      }
      if (signal.aborted) return
      if (next.length > photos.length) patch(next)
      fail(bad.join('\n'))
    })
  }
  const open = useEffectEvent(() => {
    if (receiver?.initial) add([receiver.initial])
    else if (example) add(null)
  })
  const paste = useEffectEvent((e: ClipboardEvent) => {
    if (locked || view || (!receiver && document.querySelector('dialog[open]'))) return
    const selected = Array.from(e.clipboardData?.files || []).filter((f) => f.type.startsWith('image/'))
    if (selected.length) {
      e.preventDefault()
      add(selected)
    }
  })
  useEffect(() => {
    let active = true
    queueMicrotask(() => {
      if (active) open()
    })
    function onPaste(e: ClipboardEvent) {
      paste(e)
    }
    document.addEventListener('paste', onPaste)
    return () => {
      active = false
      controller.current?.abort()
      controller.current = null
      document.removeEventListener('paste', onPaste)
    }
  }, [])
  function detect() {
    void run(async (signal) => {
      setSuggest([])
      const proposals = await detectSeams(photos, signal, status)
      if (signal.aborted) return
      if (proposals.some(Boolean)) setSuggest(proposals)
      else hint('没有找到足够明确的重叠。带固定页眉或底栏的截图，可以先手动裁去这些区域再检查。')
    })
  }
  function build() {
    if (!photos.length || issue || layoutIssue || locked) return
    clear()
    void run(async (signal) => {
      const made: Made[] = [],
        bad: string[] = []
      const used = new Set<string>()
      if (mode === 'compress') {
        const encoder = c.format === 'webp' && !(await nativeWebP()) ? new LocalWebP() : undefined
        let sum = 0
        try {
          for (const [i, src] of photos.entries()) {
            if (signal.aborted) return
            status('正在压缩 ' + (i + 1) + ' / ' + photos.length)
            try {
              const out = await packPhoto(src, c, used, signal, encoder)
              if (sum + out.blob.size > 80000000) {
                bad.push('成品合计超过 80 MB，余下 ' + (photos.length - i) + ' 张请分批处理。')
                break
              }
              made.push(out)
              sum += out.blob.size
            } catch (e) {
              if (signal.aborted) return
              bad.push(src.file.name + ' · ' + fault(e))
            }
          }
        } finally {
          encoder?.close()
        }
      } else {
        try {
          made.push(
            mode === 'stitch'
              ? await joinPictures(photos, j, signal, status)
              : await makePaper(photos, p, signal, status),
          )
        } catch (e) {
          if (!signal.aborted) bad.push(fault(e))
        }
      }
      if (signal.aborted) return
      setResults({ mode, files: made })
      fail(bad.join('\n'))
      requestAnimationFrame(() => anchor.current?.scrollIntoView({ block: 'start' }))
    })
  }
  function updateJoin(change: Partial<JoinOptions>) {
    if (change.horizontal !== undefined && change.horizontal !== j.horizontal)
      patch(photos.map((s) => ({ ...s, start: 0, end: 0 })))
    else clear()
    setJ({ ...j, ...change })
  }
  async function all() {
    setZipping(true)
    try {
      await zip(files, '顺手铺-批量压缩')
    } catch (e) {
      fail(fault(e))
    } finally {
      setZipping(false)
    }
  }

  const canCrop = mode === 'stitch' && photos.length === 1
  return (
    <div className="stack photo-studio">
      <div className="row between photo-nav">
        {onMode && modes.length > 1 && (
          <div className="tabs" aria-label="切换图片工具">
            {modes.map((id) => (
              <button
                key={id}
                aria-pressed={mode === id}
                disabled={locked}
                onClick={() => {
                  if (mode !== id) {
                    clear()
                    onMode(id)
                  }
                }}
              >
                {titleOf[id]}
              </button>
            ))}
          </div>
        )}
        <span className="tag muted small">
          <ShieldCheck size={18} />
          {receiver ? '先在本机处理，确认提交时才上传' : '本机处理，图片不上传'}
        </span>
      </div>
      {receiver && (
        <p className="muted small">
          本次接受{' '}
          {receiver.allowed.filter((t) => ['jpeg', 'jpg', 'png', 'webp', 'pdf'].includes(t)).join(' / ')}
          ，单份不超过 {receiver.limit / MB} MB（{receiver.limit.toLocaleString('zh-CN')}{' '}
          字节）。选择一份成品填入提交表。
        </p>
      )}
      <fieldset className="photo-grid" disabled={locked}>
        <div className="stack photo-work">
          <PictureList
            photos={photos}
            mode={mode}
            horizontal={j.horizontal}
            locked={locked}
            add={add}
            sample={() => add(null)}
            patch={patch}
            active={active}
            focus={focus}
            detect={detect}
            trims={suggest}
            ignore={() => setSuggest([])}
            undo={prior ? () => patch(prior) : undefined}
            allowSample={!example && !receiver}
          />
          {photos.length > 0 && !issue && !layoutIssue && (
            <section className="panel photo-sample">
              <ImagePreview
                photos={photos}
                index={active}
                change={focus}
                adjust={(position) =>
                  patch(photos.map((src, i) => (i === active ? { ...src, position } : src)))
                }
                mode={mode}
                c={c}
                j={j}
                p={p}
              />
            </section>
          )}
        </div>
        <section className="panel stack photo-options">
          <h2>{settings[mode]}</h2>
          {mode === 'compress' ? (
            <CompressionSettings
              spec={c}
              allowed={receiver?.allowed}
              share={!receiver && !example && !issue}
              update={(v) => {
                clear()
                setC({ ...c, ...v })
              }}
            />
          ) : mode === 'stitch' ? (
            <JoinSettings spec={j} allowed={receiver?.allowed} update={updateJoin} />
          ) : (
            <PaperSettings
              spec={p}
              update={(v) => {
                clear()
                setP({ ...p, ...v })
              }}
            />
          )}
          <Notice bad>{issue || layoutIssue}</Notice>

          <button
            className="btn primary photo-build"
            onClick={build}
            disabled={!photos.length || !!issue || !!layoutIssue}
          >
            {canCrop ? '导出单张图片' : buttons[mode]}
            {photos.length > 1 && mode === 'compress' ? '（' + photos.length + ' 张）' : ''}
            <ArrowRight />
          </button>
        </section>
      </fieldset>
      {busy && (
        <div className="photo-busy row between">
          <Spinner>{busy}</Spinner>
          <button
            className="btn"
            onClick={() => {
              controller.current?.abort()
              status('正在取消')
            }}
          >
            取消
          </button>
        </div>
      )}
      <div className="stack tight photo-messages" ref={anchor}>
        {error && (
          <Notice bad>
            <div className="pre">{error}</div>
          </Notice>
        )}
        <Notice>{note}</Notice>
        {files.length > 0 && (
          <section className="panel stack photo-results">
            <div className="row between">
              <h2>
                <CheckCircle2 />{' '}
                {mode === 'compress'
                  ? '已完成 ' + files.length + ' / ' + photos.length + ' 张'
                  : '成品已生成'}
              </h2>
              {files.length > 1 && (
                <button className="btn primary" disabled={locked} onClick={all}>
                  <FileArchive />
                  {zipping ? '正在打包' : '打包下载 ZIP'}
                </button>
              )}
            </div>
            {receiver && (
              <p className="small muted">请先核对内容，点“使用这份文件”后还需在收集箱确认提交。</p>
            )}
            {files.map((out) => (
              <Output key={out.name} out={out} preview={() => show(out)} receiver={receiver} />
            ))}
          </section>
        )}
      </div>
      {!example && !receiver && (!!error || files.length > 0) && (
        <div className="row end small">
          <a
            className="text-link"
            target="_blank"
            rel="noreferrer"
            href={(sharingEnabled ? '' : hosted) + feedbackLink(mode)}
          >
            处理结果有问题？反馈给我们
          </a>
        </div>
      )}
      <p className="muted meta">
        仅支持静态图片。离开或刷新页面后会清空这批文件，请及时下载。
        {onMode && modes.length > 1 ? '用上方按钮切换工具可沿用图片和顺序。' : ''}
      </p>
      {view && <ResultPreview out={view} close={() => show(undefined)} />}
    </div>
  )
}

function Output({ out, preview, receiver }: { out: Made; preview: () => void; receiver?: Receiver }) {
  const name =
    receiver && !receiver.allowed.includes('jpg') && receiver.allowed.includes('jpeg')
      ? out.name.replace(/\.jpg$/, '.jpeg')
      : out.name
  const issue = !receiver
    ? ''
    : !receiver.allowed.includes(ext(name))
      ? '请改用本次收集支持的格式。'
      : out.blob.size > receiver.limit
        ? '文件仍超出限制，请减小尺寸或改用其他格式。'
        : ''
  return (
    <div className="photo-output">
      <div className="row">
        <button className="photo-thumb" aria-label={'预览 ' + name} onClick={preview}>
          {out.pages ? <FileText size={28} /> : <img src={out.thumb} alt="" />}
        </button>
        <div className="grow small">
          <b className="photo-name">{name}</b>
          <div className="muted">
            {out.original && printBytes(out.original.file.size) + ' → '}
            <strong>{printBytes(out.blob.size)}</strong>
          </div>
          <div className="muted meta">{out.detail}</div>
        </div>
      </div>
      <div className="row">
        <button className="btn" onClick={preview}>
          <Eye />
          预览
        </button>
        <button className={'btn' + (receiver ? '' : ' primary')} onClick={() => save(out.blob, name)}>
          <Download />
          下载
        </button>
        {receiver && !issue && (
          <button
            className="btn primary"
            onClick={() => receiver.use(new File([out.blob], name, { type: out.blob.type }))}
          >
            使用这份文件
          </button>
        )}
      </div>
      {issue && <div className="red small">{issue}</div>}
    </div>
  )
}
