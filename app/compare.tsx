'use client'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Download, FolderOpen, ImagePlus, ShieldCheck, Share2, RefreshCw } from 'lucide-react'
import { sharingEnabled } from '@/lib/hosting'
import { DAY, type Snapshot } from '@/lib/common'
import { canvasOf, compress, fault, save } from '@/lib/client'
import { compare, difference, readDocument } from '@/lib/diff'
import { Copy, Create, Expiry, Modal, Notice, Spinner } from './ui'

type Both = [string, string]
type Mode = 'text' | 'images'
const sample: Both = [
  '周六下午 14:00 在公园东门集合。\n请在周四之前报名。\n活动提供饮用水。',
  '周日下午 15:30 在公园南门集合。\n请在周五之前报名。\n活动提供饮用水，请自备水杯。',
]
const sides = ['旧版', '新版']
const put = (arr: Both, i: number, v: string): Both => (i ? [arr[0], v] : [v, arr[1]])
function TextResult({ s }: { s: Both }) {
  const [spaces, ignore] = useState(false),
    [unified, together] = useState(false)
  const r = useMemo(() => compare(s[0], s[1], spaces), [s, spaces])
  return (
    <div className="stack">
      <div className="row between">
        <div className="row">
          <b>差异</b>
          <span className="del-label">删除 {r.minus} 字符</span>
          <span className="add-label">新增 {r.plus} 字符</span>
        </div>
        <div className="tabs">
          <button aria-pressed={!unified} onClick={() => together(false)}>
            左右对比
          </button>
          <button aria-pressed={unified} onClick={() => together(true)}>
            合并查看
          </button>
        </div>
      </div>
      <div className="row between">
        <label className="check">
          <input type="checkbox" checked={spaces} onChange={(e) => ignore(e.target.checked)} />
          忽略并隐藏空白字符
        </label>
        {r.summary && (
          <div className="actions">
            <Copy value={r.summary} label="复制改动" />
            <button
              className="btn"
              onClick={() =>
                save(new Blob([r.summary], { type: 'text/plain;charset=utf-8' }), '改动清单.txt')
              }
            >
              <Download />
              导出改动
            </button>
          </div>
        )}
      </div>
      {r.coarse && <Notice>差异较多，已改用整行或整段标记。</Notice>}
      {!r.summary ? (
        <div className="notice">两版文字一致。</div>
      ) : (
        <div className={unified ? '' : 'two'}>
          {(unified ? [2] : [0, 1]).map((i) => (
            <div className="diff-pane" key={i}>
              <b>{sides[i] || '合并对比'}</b>
              <div className="pre">
                {r.parts.map((v, j) =>
                  v.added ? (
                    i !== 0 && <ins key={j}>{v.value}</ins>
                  ) : v.removed ? (
                    i !== 1 && <del key={j}>{v.value}</del>
                  ) : (
                    <span key={j}>{v.value}</span>
                  ),
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
function ImageResult({ s }: { s: Both }) {
  const [style, mode] = useState(0),
    [slide, move] = useState(50),
    [tol, adjust] = useState(16)
  const [count, c] = useState(''),
    [size, resize] = useState(''),
    [err, error] = useState('')
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    if (style !== 1) return
    const images = s.map((src) => {
      const img = new Image()
      img.src = src
      return img
    })
    let alive = true
    Promise.all(images.map((a) => a.decode()))
      .then(() => {
        if (!alive || !canvas.current) return
        const el = canvas.current,
          ctx = el.getContext('2d', { willReadFrequently: true })!
        const w = (el.width = Math.max(...images.map((a) => a.naturalWidth))),
          h = (el.height = Math.max(...images.map((a) => a.naturalHeight)))
        const [a, b] = images.map((img) => {
          ctx.fillStyle = 'white'
          ctx.fillRect(0, 0, w, h)
          ctx.drawImage(img, 0, 0)
          return ctx.getImageData(0, 0, w, h)
        })
        const { out, hits } = difference(a.data, b.data, tol)
        a.data.set(out)
        ctx.putImageData(a, 0, 0)
        c(((hits * 100) / (w * h)).toFixed(2) + '% 像素不同')
        resize(images.map((i) => i.naturalWidth + ' × ' + i.naturalHeight).join(' / '))
      })
      .catch(() => {
        if (alive) error('无法分析这组图片。')
      })
    return () => {
      alive = false
    }
  }, [s, style, tol])
  return (
    <div className="stack">
      <div className="row between">
        <h2>图片对比</h2>
        <div className="tabs">
          {['滑动', '差异高亮', '并排'].map((name, i) => (
            <button key={name} aria-pressed={style === i} onClick={() => mode(i)}>
              {name}
            </button>
          ))}
        </div>
      </div>
      {style === 0 ? (
        <>
          <div className="slider-pics">
            <img src={s[1]} alt="新版图片" />
            <img src={s[0]} alt="旧版图片" style={{ clipPath: 'inset(0 ' + (100 - slide) + '% 0 0)' }} />
            <i style={{ left: slide + '%' }} />
            <input
              type="range"
              min="0"
              max="100"
              aria-label="滑动对比位置"
              value={slide}
              onChange={(e) => move(+e.target.value)}
            />
          </div>
          <div className="row between small muted">
            <span>左侧 · 旧版</span>
            <span>拖动分界线</span>
            <span>右侧 · 新版</span>
          </div>
        </>
      ) : style === 1 ? (
        <>
          <div className="row between">
            <b>{count}</b>
            <span className="muted small">{size}</span>
          </div>
          <label className="field">
            容差 {tol} / 255
            <input type="range" min="0" max="255" value={tol} onChange={(e) => adjust(+e.target.value)} />
          </label>
          <canvas className="image-diff" ref={canvas} />
          <p className="small muted">
            按处理后的像素从左上角对齐，空白补白色。单个颜色通道差值超过容差的位置标红。
          </p>
          <button
            className="btn"
            onClick={() => canvas.current?.toBlob((b) => b && save(b, '差异高亮.png'))}
          >
            <Download />
            下载差异图
          </button>
          <Notice bad>{err}</Notice>
        </>
      ) : (
        <div className="two">
          {s.map((v, i) => (
            <figure key={i} className="diff-pane">
              <b>{sides[i]}</b>
              <img src={v} alt={sides[i]} />
            </figure>
          ))}
        </div>
      )}
    </div>
  )
}
export function SharedDiff({ room }: { room: Snapshot }) {
  return (
    <section className="panel stack">
      {room.config.compare === 'text' ? (
        <TextResult s={room.config.sides!} />
      ) : (
        <>
          <Notice>这份分享使用压缩预览图，像素差异可能包含压缩产生的变化。</Notice>
          <ImageResult s={room.config.sides!} />
        </>
      )}
    </section>
  )
}
export default function Compare() {
  const [mode, change] = useState<Mode>('text'),
    [text, write] = useState<Both>(['', '']),
    [pics, pick] = useState<Both>(['', ''])
  const [names, setNames] = useState<Both>(['', '']),
    [picNames, rename] = useState<Both>(['', ''])
  const [result, set] = useState<Both | null>(null),
    [share, publish] = useState<Both | null>(null),
    [ttl, time] = useState(DAY)
  const [busy, load] = useState(''),
    [err, error] = useState('')
  const body = mode === 'text' ? text : pics
  const results = useRef<HTMLDivElement>(null)
  function compareNow(v: Both) {
    set(v)
    error('')
    requestAnimationFrame(() => results.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
  }
  async function take(i: number, file?: File) {
    if (!file || busy) return
    load('正在本地读取')
    error('')
    set(null)
    try {
      if (mode === 'text') {
        const v = await readDocument(file)
        write((old) => put(old, i, v))
        setNames((old) => put(old, i, file.name))
      } else {
        const canvas = await canvasOf(file, 2400)
        const src = canvas.toDataURL('image/png')
        pick((old) => put(old, i, src))
        rename((old) => put(old, i, file.name + ' · ' + canvas.width + ' × ' + canvas.height))
      }
    } catch (e) {
      error(fault(e))
    } finally {
      load('')
    }
  }
  async function prepShare() {
    if (!result) return
    error('')
    load('正在准备分享')
    try {
      if (mode === 'text') publish(result)
      else {
        const shrink = async (src: string) => compress(await (await fetch(src)).blob(), 1300, 320000)
        publish([await shrink(result[0]), await shrink(result[1])])
      }
    } catch (e) {
      error(fault(e))
    } finally {
      load('')
    }
  }
  return (
    <div className="stack">
      <section className="panel stack">
        <div className="row between">
          <div className="tabs">
            {(['text', 'images'] as Mode[]).map((key, i) => (
              <button
                key={key}
                aria-pressed={mode === key}
                disabled={!!busy}
                onClick={() => {
                  change(key)
                  set(null)
                  error('')
                }}
              >
                {i ? '图片' : '文字与文档'}
              </button>
            ))}
          </div>
          <span className="tag muted small">
            <ShieldCheck size={17} />
            默认仅在本机处理
          </span>
        </div>
        <div className="two">
          {sides.map((label, i) => (
            <div
              className="stack tight"
              key={label}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault()
                void take(i, e.dataTransfer.files[0])
              }}
            >
              <div className="row between">
                <h3>{label}</h3>
                <label className="text-link small upload">
                  <FolderOpen />
                  选择文件
                  <input
                    type="file"
                    disabled={!!busy}
                    accept={
                      mode === 'text'
                        ? '.pdf,.docx,.txt,.md,.csv,.json,.log,.ts,.js,.css,.py,.xml,.html,.yml,.tsv'
                        : 'image/png,image/jpeg,image/webp'
                    }
                    onChange={(e) => {
                      void take(i, e.target.files?.[0])
                      e.target.value = ''
                    }}
                  />
                </label>
              </div>
              {mode === 'text' ? (
                <textarea
                  rows={9}
                  maxLength={75000}
                  aria-label={label + '文本'}
                  placeholder={'粘贴' + label + '文字，或拖入文档'}
                  value={text[i]}
                  onChange={(e) => {
                    write(put(text, i, e.target.value))
                    setNames(put(names, i, ''))
                    set(null)
                  }}
                />
              ) : (
                <label className="upload dropzone">
                  {pics[i] ? (
                    <img alt={label} src={pics[i]} />
                  ) : (
                    <>
                      <ImagePlus />
                      <span>拖入或选择{label}图片</span>
                    </>
                  )}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    disabled={!!busy}
                    onChange={(e) => {
                      void take(i, e.target.files?.[0])
                      e.target.value = ''
                    }}
                  />
                </label>
              )}
              <p className="muted small">
                {mode === 'text' ? names[i] || text[i].length + ' / 75,000 字符' : picNames[i]}
              </p>
            </div>
          ))}
        </div>
        <p className="muted small">
          {mode === 'text'
            ? '支持 TXT、Markdown、文本 PDF 和 DOCX 等。提取正文对比，不比较排版与扫描图。'
            : '支持 JPG、PNG、WebP。长边超过 2400 像素时缩小，透明部分铺白。'}
        </p>
        <Notice bad>{err}</Notice>
        <div className="row between">
          <div className="actions">
            {mode === 'text' && !body.some(Boolean) && (
              <button
                className="text-link"
                disabled={!!busy}
                onClick={() => {
                  write(sample)
                  compareNow(sample)
                }}
              >
                试试示例
              </button>
            )}
            <button
              className="btn"
              disabled={!!busy}
              onClick={() => {
                set(null)
                error('')
                if (mode === 'text') {
                  write(['', ''])
                  setNames(['', ''])
                } else {
                  pick(['', ''])
                  rename(['', ''])
                }
              }}
            >
              <RefreshCw />
              清空
            </button>
          </div>
          <button
            className="btn primary"
            disabled={!!busy || !body.every((v) => !!v.trim())}
            onClick={() => compareNow(body)}
          >
            {busy ? <Spinner>{busy}</Spinner> : '开始对比'}
          </button>
        </div>
      </section>
      {result && (
        <section className="panel stack" ref={results}>
          {mode === 'text' ? <TextResult s={result} /> : <ImageResult s={result} />}
          <hr />
          <div className="row between">
            <span className="muted small">当前结果没有上传</span>
            {sharingEnabled && (
              <button disabled={!!busy} className="btn" onClick={prepShare}>
                <Share2 />
                分享设置
              </button>
            )}
          </div>
        </section>
      )}
      {sharingEnabled && share && (
        <Modal title="创建只读分享" close={() => publish(null)}>
          <Notice>
            {mode === 'text'
              ? '将上传左右两版的完整文字，包括未改动的部分。'
              : '将上传两张压缩预览图，压缩可能改变少量像素。'}
            拿到参与链接的人都能查看，请先确认没有隐私内容。
          </Notice>
          <Expiry value={ttl} change={time} />
          <Create
            job={{
              kind: 'diff',
              title: mode === 'text' ? '文档对比' : '图片对比',
              data: { compare: mode, sides: share },
              ttl,
            }}
            label="生成分享链接"
          />
        </Modal>
      )}
    </div>
  )
}
