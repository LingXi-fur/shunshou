'use client'
import { useEffect, useRef, useState } from 'react'
import { ImageDown, Download } from 'lucide-react'
import { fault, save, zip } from '@/lib/client'
import type { ResultCard, prepareCard } from '@/lib/result-card'
import { Modal, Notice, Spinner } from './ui'

type Plan = ReturnType<typeof prepareCard>
function Preview({ card, close }: { card: ResultCard; close: () => void }) {
  const [plan, setPlan] = useState<Plan>()
  const [page, go] = useState(0)
  const [image, setImage] = useState<{ index: number; url: string; blob: Blob }>()
  const [error, warn] = useState('')
  const [progress, tell] = useState('')
  const run = useRef<AbortController | null>(null)
  useEffect(() => {
    let active = true
    import('@/lib/result-card')
      .then(({ prepareCard }) => {
        if (active) setPlan(prepareCard(card))
      })
      .catch((e) => {
        if (active) warn(fault(e))
      })
    return () => {
      active = false
      run.current?.abort()
    }
  }, [card])
  useEffect(() => {
    if (!plan) return
    let url = '',
      live = true
    plan
      .render(page)
      .then((blob) => {
        if (!live) return
        url = URL.createObjectURL(blob)
        setImage({ index: page, url, blob })
      })
      .catch((e) => {
        if (live) warn(fault(e))
      })
    return () => {
      live = false
      if (url) URL.revokeObjectURL(url)
    }
  }, [plan, page])
  const filename = (i: number) =>
    card.kind + (plan && plan.pages > 1 ? '-' + String(i + 1).padStart(2, '0') : '') + '.png'
  async function bundle() {
    if (!plan || run.current) return
    const task = new AbortController()
    run.current = task
    try {
      const items = []
      for (let i = 0; i < plan.pages; i++) {
        tell('生成图片 ' + (i + 1) + ' / ' + plan.pages)
        const blob = i === image?.index ? image.blob : await plan.render(i)
        if (task.signal.aborted) return
        items.push({ name: filename(i), blob })
      }
      await zip(items, card.kind, task.signal)
    } catch (e) {
      if (!task.signal.aborted) warn(fault(e))
    } finally {
      if (run.current === task) {
        run.current = null
        tell('')
      }
    }
  }
  const current = image?.index === page ? image : null
  const cancel = () => {
    run.current?.abort()
    run.current = null
    tell('')
  }
  return (
    <Modal
      title={card.kind + '预览'}
      close={() => {
        cancel()
        close()
      }}
    >
      <p className="small muted">图片包含名单或金额。请核对后再分享，手机上也可长按图片保存。</p>
      {error ? (
        <Notice bad>{error}</Notice>
      ) : (
        <>
          {current ? (
            <img
              className="people-poster"
              alt={card.kind + '第 ' + (page + 1) + ' 张'}
              src={current.url}
            />
          ) : (
            <Spinner>正在生成图片…</Spinner>
          )}
          {plan && plan.pages > 1 && (
            <div className="row between">
              <button className="btn" disabled={!!progress || !page} onClick={() => go(page - 1)}>
                上一张
              </button>
              <span>
                {page + 1} / {plan.pages}
              </span>
              <button
                className="btn"
                disabled={!!progress || page + 1 === plan.pages}
                onClick={() => go(page + 1)}
              >
                下一张
              </button>
            </div>
          )}
          {progress ? (
            <div className="row between">
              <Spinner>{progress}</Spinner>
              <button className="btn" onClick={cancel}>
                取消打包
              </button>
            </div>
          ) : (
            <div className="actions">
              <button
                className="btn primary"
                disabled={!current}
                onClick={() => current && save(current.blob, filename(page))}
              >
                <Download />
                下载当前图片
              </button>
              {plan && plan.pages > 1 && (
                <button className="btn" disabled={!current} onClick={bundle}>
                  打包全部图片
                </button>
              )}
            </div>
          )}
        </>
      )}
    </Modal>
  )
}
export default function ResultImage({
  label,
  make,
  disabled = false,
}: {
  label: string
  make: () => ResultCard
  disabled?: boolean
}) {
  const [card, open] = useState<ResultCard>()
  return (
    <>
      <button type="button" className="btn" disabled={disabled} onClick={() => open(make())}>
        <ImageDown />
        {label}
      </button>
      {card && <Preview card={card} close={() => open(undefined)} />}
    </>
  )
}
