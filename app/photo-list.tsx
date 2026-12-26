'use client'
import { useRef, useState, type DragEvent } from 'react'
import {
  ArrowDown,
  ArrowUp,
  RotateCw,
  Trash2,
  ArrowDownAZ,
  ScanLine,
  Images,
  ImagePlus,
  GripVertical,
} from 'lucide-react'
import { dimensions, rotated, printBytes, type ImageMode } from '@/lib/image-plan'
import type { Photo } from '@/lib/image-engine'
import { Notice } from './ui'
import { Numeric } from './photo-options'

function CommonCuts({
  photos,
  horizontal,
  apply,
}: {
  photos: Photo[]
  horizontal: boolean
  apply: (next: Photo[]) => void
}) {
  const [leading, from] = useState(0)
  const [trailing, to] = useState(0)
  const [keep, allow] = useState(true)
  const changed = photos.map((src, i) => ({
    ...src,
    start: i === 0 && keep ? 0 : leading,
    end: i === photos.length - 1 && keep ? 0 : trailing,
  }))
  const invalid = changed.some(
    (src) =>
      !Number.isInteger(src.start) ||
      !Number.isInteger(src.end) ||
      src.start < 0 ||
      src.end < 0 ||
      src.start + src.end >= (horizontal ? rotated(src).width : rotated(src).height),
  )
  return (
    <details className="common-cuts">
      <summary>{horizontal ? '批量裁掉左右边缘' : '批量去掉顶栏和底栏'}</summary>
      <div className="stack tight">
        <div className="photo-pair">
          <Numeric
            label={(horizontal ? '左侧' : '顶部') + ' (px)'}
            min={0}
            max={55000000}
            value={leading}
            set={from}
          />
          <Numeric
            label={(horizontal ? '右侧' : '底部') + ' (px)'}
            min={0}
            max={55000000}
            value={trailing}
            set={to}
          />
        </div>
        <label className="row small">
          <input type="checkbox" checked={keep} onChange={(e) => allow(e.target.checked)} />
          {horizontal ? '保留首张左侧和末张右侧' : '保留第一张顶栏和最后一张底栏'}
        </label>
        <div className="row">
          <button
            className="btn"
            disabled={invalid || !(leading || trailing)}
            onClick={() => apply(changed)}
          >
            批量裁剪
          </button>
          <span className={invalid ? 'small red' : 'muted meta'}>
            {invalid ? '请填写整数，每张图至少保留 1 像素。' : '会替换这批图片原有的裁剪。'}
          </span>
        </div>
      </div>
    </details>
  )
}
export function PictureList({
  photos,
  mode,
  horizontal,
  locked,
  add,
  sample,
  patch,
  active,
  focus,
  detect,
  trims,
  ignore,
  undo,
  allowSample,
}: {
  photos: Photo[]
  mode: ImageMode
  horizontal: boolean
  locked: boolean
  add: (files: File[]) => void
  sample: () => void
  patch: (next: Photo[], activeId?: string, auto?: boolean) => void
  active: number
  focus: (index: number) => void
  detect: () => void
  trims: number[]
  ignore: () => void
  undo?: () => void
  allowSample: boolean
}) {
  const dragged = useRef('')
  const stitch = mode === 'stitch'
  const vertical = stitch && !horizontal
  const total = photos.reduce((sum, p) => sum + p.file.size, 0)
  function move(from: number, to: number) {
    if (from < 0 || from >= photos.length || from === to || to < 0 || to >= photos.length || locked)
      return
    const next = [...photos]
    next.splice(to, 0, ...next.splice(from, 1))
    patch(next, photos[from].id)
  }
  function edit(item: Photo, change: Partial<Photo>) {
    patch(
      photos.map((src) => (src === item ? { ...src, ...change } : src)),
      item.id,
    )
  }
  function onDrop(e: DragEvent, at?: number) {
    e.preventDefault()
    if (locked) return
    if (e.dataTransfer.files.length) add(Array.from(e.dataTransfer.files))
    else if (dragged.current && at != null)
      move(
        photos.findIndex((p) => p.id === dragged.current),
        at,
      )
    dragged.current = ''
  }
  return (
    <section className="panel stack photo-source">
      <div className="row between">
        <h2>{photos.length ? '已选 ' + photos.length + ' 张' : '添加图片'}</h2>
        {photos.length ? (
          <div className="row small">
            <span className="muted">{printBytes(total)}</span>
            {photos.length > 1 && (
              <button
                className="text-link"
                onClick={() =>
                  patch(
                    [...photos].sort((a, b) =>
                      a.file.name.localeCompare(b.file.name, 'zh-CN', { numeric: true }),
                    ),
                  )
                }
              >
                <ArrowDownAZ />
                按文件名
              </button>
            )}
            <button className="text-link red" onClick={() => patch([])}>
              清空
            </button>
          </div>
        ) : (
          allowSample && (
            <button className="text-link small" onClick={sample}>
              <Images />
              用示例试试
            </button>
          )
        )}
      </div>
      <label
        className={'upload dropzone photo-add' + (photos.length ? ' compact' : '')}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => onDrop(e)}
      >
        <ImagePlus />
        <b>{photos.length ? '继续添加图片' : '点击选择、拖入或粘贴图片'}</b>
        {!photos.length && (
          <span>
            JPG、PNG、WebP · 最多 24 张<br />
            单张 25 MB 以内，合计不超过 120 MB
          </span>
        )}
        <input
          type="file"
          aria-label="添加图片"
          accept="image/jpeg,image/png,image/webp"
          multiple
          onChange={(e) => {
            add(Array.from(e.target.files || []))
            e.target.value = ''
          }}
        />
      </label>
      {!photos.length ? (
        <div className="photo-tip small muted">
          <b>可以这样用</b>
          <p>
            {mode === 'compress'
              ? '报名表要求照片小于 200 KB？选好大小和像素，批量处理后打包下载。'
              : mode === 'pdf'
                ? '把拍下来的几页作业排好顺序，合成一份大小符合要求的 PDF。'
                : '把几张聊天截图接成一张长图。相邻截图有重叠时，可以先检查再裁去重复部分。'}
          </p>
        </div>
      ) : (
        <>
          {stitch && (
            <div className="row between small">
              {vertical && photos.length > 1 && (
                <button className="btn" onClick={detect}>
                  <ScanLine />
                  识别重叠
                </button>
              )}
              <div className="row">
                {undo && (
                  <button className="text-link" onClick={undo}>
                    撤销上次裁剪
                  </button>
                )}
                {photos.some((p) => p.start || p.end) && (
                  <button
                    className="text-link"
                    onClick={() => patch(photos.map((p) => ({ ...p, start: 0, end: 0 })))}
                  >
                    重置裁剪
                  </button>
                )}
              </div>
            </div>
          )}
          {stitch && photos.length > 1 && (
            <CommonCuts
              key={String(horizontal)}
              photos={photos}
              horizontal={horizontal}
              apply={(next) => patch(next, undefined, true)}
            />
          )}
          {vertical && trims.length > 0 && (
            <Notice>
              <p>
                相邻图片可能重叠。建议
                {trims
                  .map((n, i) => (n ? '第 ' + (i + 1) + ' 张顶部裁 ' + n + ' px' : ''))
                  .filter(Boolean)
                  .join('，')}
                。请核对画面。
              </p>
              <div className="row">
                <button
                  className="btn"
                  onClick={() =>
                    patch(
                      photos.map((p, i) => ({ ...p, start: p.start + trims[i] })),
                      undefined,
                      true,
                    )
                  }
                >
                  应用建议
                </button>
                <button className="text-link" onClick={ignore}>
                  忽略
                </button>
              </div>
            </Notice>
          )}
          {photos.length > 1 && (
            <div className="muted meta">
              可拖动图片或点箭头排序。{stitch ? '裁剪只对拼图生效。' : '点缩略图切换预览。'}
            </div>
          )}
          <ol className="photo-items">
            {photos.map((src, i) => {
              const size = rotated(src)
              const extent = horizontal ? size.width : size.height
              const crop = (key: 'start' | 'end', n: number) => {
                const remain = extent - 1 - (key === 'start' ? src.end : src.start)
                edit(src, {
                  [key]: Number.isFinite(n) ? Math.min(Math.max(0, Math.floor(n)), remain) : 0,
                })
              }
              return (
                <li
                  key={src.id}
                  draggable={photos.length > 1 && !locked}
                  onDragStart={(e) => {
                    dragged.current = src.id
                    e.dataTransfer.setData('text/plain', String(i + 1))
                    e.dataTransfer.effectAllowed = 'move'
                  }}
                  onDragEnd={() => {
                    dragged.current = ''
                  }}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => onDrop(e, i)}
                  className={'photo-item' + (!stitch && active === i ? ' chosen' : '')}
                >
                  <div className="photo-card">
                    <button
                      className="photo-thumb"
                      onClick={() => focus(i)}
                      aria-label={'预览第 ' + (i + 1) + ' 张'}
                      disabled={stitch}
                    >
                      <img
                        src={src.thumb}
                        alt=""
                        draggable={false}
                        style={{ transform: 'rotate(' + src.turn * 90 + 'deg)' }}
                      />
                      <span>{i + 1}</span>
                    </button>
                    <div className="photo-info">
                      <b className="photo-name" title={src.file.name}>
                        {src.file.name}
                      </b>
                      <span className="muted meta">
                        {dimensions(size)} · {printBytes(src.file.size)}
                      </span>
                    </div>
                    <div className="row photo-actions">
                      {photos.length > 1 && (
                        <>
                          <GripVertical className="grip" aria-hidden="true" />
                          <button
                            className="icon"
                            aria-label={'上移第 ' + (i + 1) + ' 张'}
                            disabled={i === 0}
                            onClick={() => move(i, i - 1)}
                          >
                            <ArrowUp />
                          </button>
                          <button
                            className="icon"
                            aria-label={'下移第 ' + (i + 1) + ' 张'}
                            disabled={i === photos.length - 1}
                            onClick={() => move(i, i + 1)}
                          >
                            <ArrowDown />
                          </button>
                        </>
                      )}
                      <button
                        className="icon"
                        aria-label={'顺时针旋转第 ' + (i + 1) + ' 张'}
                        onClick={() =>
                          edit(src, { turn: (src.turn + 1) % 4, start: 0, end: 0, position: 50 })
                        }
                      >
                        <RotateCw />
                      </button>
                      <button
                        className="icon red"
                        aria-label={'移除第 ' + (i + 1) + ' 张'}
                        onClick={() => patch(photos.filter((v) => v !== src))}
                      >
                        <Trash2 />
                      </button>
                    </div>
                  </div>
                  {stitch && (
                    <div className="photo-pair photo-cuts">
                      <Numeric
                        label={(horizontal ? '左' : '上') + '裁 (px)'}
                        min={0}
                        max={extent - 1 - src.end}
                        value={src.start}
                        set={(n) => crop('start', n)}
                      />
                      <Numeric
                        label={(horizontal ? '右' : '下') + '裁 (px)'}
                        min={0}
                        max={extent - 1 - src.start}
                        value={src.end}
                        set={(n) => crop('end', n)}
                      />
                    </div>
                  )}
                </li>
              )
            })}
          </ol>
        </>
      )}
    </section>
  )
}
