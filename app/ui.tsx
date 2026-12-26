'use client'
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { Check, Copy as CopySvg, LoaderCircle, X, TriangleAlert, Info } from 'lucide-react'
import { DAY, describeDuration } from '@/lib/common'
import { copy, create, fault, type Job } from '@/lib/client'

// Read browser-only state after hydration without changing the server markup.
const stay = () => () => {}
export function useBrowserReady() {
  return useSyncExternalStore(
    stay,
    () => true,
    () => false,
  )
}
export function Notice({ children, bad = false }: { children: ReactNode; bad?: boolean }) {
  return children ? (
    <div className={'notice' + (bad ? ' bad' : '')} role={bad ? 'alert' : 'status'}>
      {bad ? <TriangleAlert /> : <Info />}
      <div>{children}</div>
    </div>
  ) : null
}
export function Spinner({ children = '加载中…' }: { children?: ReactNode }) {
  return (
    <span className="loader" role="status">
      <LoaderCircle className="spin" />
      {children}
    </span>
  )
}
export function Modal({
  title,
  wide,
  close,
  children,
}: {
  title: string
  wide?: boolean
  close: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current!
    d.showModal()
    return () => {
      d.close()
    }
  }, [])
  return (
    <dialog
      ref={ref}
      className={wide ? 'studio-dialog' : undefined}
      onCancel={close}
      aria-label={title}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="modal-content">
        <div className="row between">
          <h2>{title}</h2>
          <button className="icon" onClick={close} aria-label="关闭">
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
export function Copy({
  value,
  label = '复制',
  className = 'btn',
}: {
  value: string
  label?: string
  className?: string
}) {
  const [msg, set] = useState('')
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
  return (
    <button
      type="button"
      className={className}
      disabled={!value}
      onClick={async () => {
        clearTimeout(timer.current)
        try {
          await copy(value)
          set('已复制')
        } catch {
          set('请手动复制')
        }
        timer.current = setTimeout(() => set(''), 2200)
      }}
    >
      {msg === '已复制' ? <Check /> : <CopySvg />}
      {msg || label}
    </button>
  )
}
export function Expiry({
  value,
  change,
  short = false,
}: {
  value: number
  change: (n: number) => void
  short?: boolean
}) {
  const choices = short
    ? [600000, 3600000, 6 * 3600000, DAY, 3 * DAY, 7 * DAY]
    : [3600000, DAY, 3 * DAY, 7 * DAY, 14 * DAY, 30 * DAY]
  return (
    <label className="field">
      保留时间
      <select value={value} onChange={(e) => change(+e.target.value)}>
        {choices.map((n) => (
          <option key={n} value={n}>
            {describeDuration(n)}
          </option>
        ))}
      </select>
    </label>
  )
}
export function Create({
  job,
  disabled,
  label = '创建并分享',
  why,
}: {
  job: Job
  disabled?: boolean
  label?: string
  why?: string
}) {
  const [busy, setBusy] = useState(false),
    [err, setErr] = useState('')
  return (
    <div className="publish">
      <div className="row between">
        <span className="muted small">{why || '创建后生成参与链接和管理链接'}</span>
        <button
          type="button"
          className="btn primary"
          disabled={busy || disabled || !job.title.trim()}
          onClick={async () => {
            setBusy(true)
            setErr('')
            try {
              await create(job)
            } catch (e) {
              setErr(fault(e))
            } finally {
              setBusy(false)
            }
          }}
        >
          {busy ? <Spinner>正在创建</Spinner> : label}
        </button>
      </div>
      <Notice bad>{err}</Notice>
    </div>
  )
}
export function TaskTitle({
  label,
  value,
  change,
  placeholder,
}: {
  label: string
  value: string
  change: (v: string) => void
  placeholder: string
}) {
  return (
    <label className="field">
      {label}
      <input
        value={value}
        onChange={(e) => change(e.target.value)}
        maxLength={90}
        placeholder={placeholder}
      />
    </label>
  )
}
export function Confirm({
  label,
  detail,
  action,
  close,
}: {
  label: string
  detail: string
  action: () => Promise<void>
  close: () => void
}) {
  const [busy, setBusy] = useState(false),
    [err, setErr] = useState('')
  return (
    <Modal title={label} close={close}>
      <p>{detail}</p>
      <Notice bad>{err}</Notice>
      <div className="actions end">
        <button className="btn" onClick={close}>
          取消
        </button>
        <button
          className="btn danger"
          disabled={busy}
          onClick={async () => {
            setBusy(true)
            try {
              await action()
              close()
            } catch (e) {
              setErr(fault(e))
            } finally {
              setBusy(false)
            }
          }}
        >
          {label}
        </button>
      </div>
    </Modal>
  )
}
