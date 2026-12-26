'use client'
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { Download, ZoomIn, ZoomOut, ChevronLeft, ChevronRight } from 'lucide-react'
import { draw, fill, fitted, type Photo, type Made } from '@/lib/image-engine'
import {
  arrange,
  dimensions,
  paperLayout,
  printBytes,
  rotated,
  targetSize,
  type ImageMode,
  type Compression,
  type JoinOptions,
  type Paper,
  type Box,
} from '@/lib/image-plan'
import { save } from '@/lib/client'
import { Modal } from './ui'

export function ImagePreview({
  photos,
  index,
  change,
  adjust,
  mode,
  c,
  j,
  p,
}: {
  photos: Photo[]
  index: number
  change: (i: number) => void
  adjust: (v: number) => void
  mode: ImageMode
  c: Compression
  j: JoinOptions
  p: Paper
}) {
  const preview = useRef<HTMLCanvasElement>(null)
  const selected = photos[index]
  const delta = rotated(selected).width * c.height - rotated(selected).height * c.width
  const plan = mode === 'stitch' ? arrange(photos, j) : null
  const sheet = paperLayout(rotated(selected), p)
  const box = plan || (mode === 'pdf' ? sheet.page : targetSize(rotated(selected), c))
  const [failed, fail] = useState(false)
  useEffect(() => {
    let stopped = false
    async function paint() {
      const canvas = preview.current
      if (!canvas) return
      const stitch = mode === 'stitch' ? arrange(photos, j) : null
      const paper = paperLayout(rotated(selected), p)
      const size = stitch || (mode === 'pdf' ? paper.page : targetSize(rotated(selected), c))
      const zoom = Math.min(700 / size.width, 540 / size.height)
      canvas.width = Math.max(1, Math.round(size.width * zoom))
      canvas.height = Math.max(1, Math.round(size.height * zoom))
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error('无法预览')
      ctx.scale(canvas.width / size.width, canvas.height / size.height)
      ctx.imageSmoothingQuality = 'high'
      if (stitch) fill(ctx, j.background)
      if (mode === 'pdf') fill(ctx, 'white')
      const needed = stitch ? photos : [selected]
      for (const [i, src] of needed.entries()) {
        const img = new Image()
        img.src = src.thumb
        await img.decode()
        if (stopped) return
        if (stitch) {
          const { dest, crop } = stitch.panels[i]
          draw(ctx, img, src, dest, crop)
        } else if (mode === 'pdf') draw(ctx, img, src, paper.dest)
        else fitted(ctx, img, src, size, c.policy, c.format === 'jpg' ? 'white' : 'clear')
      }
      if (!stopped) fail(false)
    }
    paint().catch(() => {
      if (!stopped) fail(true)
    })
    return () => {
      stopped = true
    }
  }, [photos, selected, mode, c, j, p])
  return (
    <div className="photo-proof stack tight">
      <div className="row between small">
        <b>{mode === 'stitch' ? '拼接预览' : mode === 'pdf' ? '排版预览' : '构图预览'}</b>
        {mode !== 'stitch' && photos.length > 1 && (
          <PageButtons index={index} total={photos.length} change={change} />
        )}
      </div>
      <div className="proof-window">
        <canvas aria-label="预览图" ref={preview} />
      </div>
      {mode === 'compress' && c.policy === 'crop' && delta !== 0 && (
        <div className="photo-focus">
          <div className="row between small">
            <b>第 {index + 1} 张 · 裁切位置</b>
            <button className="text-link" onClick={() => adjust(50)}>
              恢复居中
            </button>
          </div>
          <div className="row small muted">
            <span>{delta > 0 ? '靠左' : '靠上'}</span>
            <input
              aria-label="裁切位置"
              className="grow"
              type="range"
              value={selected.position ?? 50}
              min={0}
              max={100}
              onChange={(e) => adjust(e.target.valueAsNumber)}
            />
            <span>{delta > 0 ? '靠右' : '靠下'}</span>
          </div>
        </div>
      )}
      {failed ? (
        <span className="small red">缩略图未显示，请在导出后查看成品。</span>
      ) : (
        <div className="meta muted">
          {mode === 'pdf'
            ? (p.size === 'image' ? '跟随图片比例' : box.width > box.height ? 'A4 横向' : 'A4 纵向') +
              ' · 共 ' +
              photos.length +
              ' 页'
            : dimensions(box) + ' px' + (mode === 'compress' && c.policy === 'auto' ? ' 以内' : '')}
          {' · 以成品为准'}
          {plan && plan.edge !== j.edge && (
            <div>
              长图过大，已同比缩小到{j.horizontal ? '高' : '宽'} {plan.edge} px，间距 {plan.gap} px。
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function PageButtons({
  index,
  total,
  change,
}: {
  index: number
  total: number
  change: (i: number) => void
}) {
  return (
    <div className="row photo-pager">
      <button
        className="icon"
        aria-label="查看上一张"
        disabled={!index}
        onClick={() => change(index - 1)}
      >
        <ChevronLeft />
      </button>
      <span>
        {index + 1} / {total}
      </span>
      <button
        className="icon"
        aria-label="查看下一张"
        disabled={index === total - 1}
        onClick={() => change(index + 1)}
      >
        <ChevronRight />
      </button>
    </div>
  )
}

export function BlobImage({ blob, alt, style }: { blob: Blob; alt: string; style?: CSSProperties }) {
  const ref = useRef<HTMLImageElement>(null)
  useEffect(() => {
    const el = ref.current!
    const url = URL.createObjectURL(blob)
    el.src = url
    return () => {
      el.removeAttribute('src')
      URL.revokeObjectURL(url)
    }
  }, [blob])
  return <img ref={ref} alt={alt} style={style} />
}

function scale(box: Box, where: { x: number; y: number } & Box): CSSProperties {
  return {
    position: 'absolute',
    left: (where.x * 100) / box.width + '%',
    top: (where.y * 100) / box.height + '%',
    width: (where.width * 100) / box.width + '%',
    height: (where.height * 100) / box.height + '%',
  }
}
export function ResultPreview({ out, close }: { out: Made; close: () => void }) {
  const [index, setIndex] = useState(0)
  const [zoom, setZoom] = useState(false)
  const [original, showOriginal] = useState(false)
  const sheet = out.pages?.[index]
  return (
    <Modal title="预览成品" close={close} wide>
      <div className="row between small">
        <b className="photo-name">{out.name}</b>
        <span>
          {out.detail} · {printBytes(out.blob.size)}
        </span>
      </div>
      <div className="row between">
        {out.original && (
          <div className="tabs">
            <button aria-pressed={!original} onClick={() => showOriginal(false)}>
              处理后
            </button>
            <button aria-pressed={original} onClick={() => showOriginal(true)}>
              原图
            </button>
          </div>
        )}
        {out.pages && <PageButtons index={index} total={out.pages.length} change={setIndex} />}
        <button className="btn" onClick={() => setZoom(!zoom)}>
          {zoom ? <ZoomOut /> : <ZoomIn />}
          {zoom ? '适应窗口' : '放大查看'}
        </button>
        <button className="btn primary" onClick={() => save(out.blob, out.name)}>
          <Download />
          下载
        </button>
      </div>
      <div className={'photo-zoom' + (zoom ? ' zoomed' : '')} key={index + '-' + original}>
        {sheet ? (
          <div
            className="photo-sheet"
            style={{
              aspectRatio: sheet.page.width + '/' + sheet.page.height,
              width: zoom
                ? (sheet.width * sheet.page.width) / sheet.dest.width + 'px'
                : 'min(100%, ' + (sheet.page.width / sheet.page.height) * 50 + 'dvh)',
            }}
          >
            <BlobImage
              alt={'第 ' + (index + 1) + ' 页'}
              blob={sheet.blob}
              style={scale(sheet.page, sheet.dest)}
            />
          </div>
        ) : (
          <BlobImage
            alt={original ? '原图' : '成品'}
            blob={original && out.original ? out.original.file : out.blob}
          />
        )}
      </div>
      {out.pages && (
        <p className="meta muted">逐页预览 PDF 中嵌入的图片和留白。文件只含图片，没有可搜索的文字层。</p>
      )}
    </Modal>
  )
}
