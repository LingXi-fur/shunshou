'use client'
import { useEffect, useMemo, useState } from 'react'
import { Plus, ImagePlus, X, CheckCircle, Check, EyeOff, Trophy } from 'lucide-react'
import { DAY, type Candidate } from '@/lib/common'
import { compress, fault } from '@/lib/client'
import { pairs, ranking, shuffled } from '@/lib/results'
import { Create, Expiry, Notice, Spinner, TaskTitle } from './ui'
import type { RoomProps } from './room'

export default function Pick() {
  const [title, t] = useState(''),
    [duel, d] = useState(false),
    [blind, b] = useState(true),
    [ttl, setTTL] = useState(DAY * 7)
  const [options, setOptions] = useState<Candidate[]>([{ label: '' }, { label: '' }])
  const [error, err] = useState(''),
    [loading, load] = useState(false)
  function change(i: number, v: Partial<Candidate>) {
    setOptions((prev) => prev.map((e, k) => (k === i ? { ...e, ...v } : e)))
  }
  const [quick, setQuick] = useState(false)
  useEffect(() => {
    if (location.search.includes('quick=1')) {
      setQuick(true)
      setTTL(3600000)
    }
  }, [])
  const limit = duel ? 6 : 10
  const candidates = options
    .filter((a) => a.image || a.label.trim())
    .map((o, i) => ({ ...o, label: o.label.trim() || '图片 ' + (i + 1) }))
  async function images(list: File[]) {
    if (!list.length) return
    load(true)
    err('')
    try {
      const arr = options.map((a) => ({ ...a }))
      for (const f of list) {
        let idx = arr.findIndex((o) => !o.image && !o.label.trim())
        if (idx === -1) idx = arr.findIndex((o) => !o.image)
        if (idx === -1 && arr.length >= limit) throw new Error('选项已满，请减少图片。')
        const image = await compress(f)
        if (idx === -1) arr.push({ label: '', image })
        else arr[idx].image = image
      }
      setOptions(arr)
    } catch (e) {
      err(fault(e))
    } finally {
      load(false)
    }
  }
  return (
    <div className="panel stack medium">
      <TaskTitle
        label="想让朋友帮你选什么？"
        value={title}
        change={t}
        placeholder="例如，哪张更适合做头像？"
      />
      <div className="row between">
        <div className="tabs" role="group" aria-label="投票方式">
          <button aria-pressed={!duel} onClick={() => d(false)}>
            直接选一项
          </button>
          <button aria-pressed={duel} disabled={options.length > 6} onClick={() => d(true)}>
            两两对决
          </button>
        </div>
        <label className="btn upload">
          {loading ? (
            <Spinner>压缩中</Spinner>
          ) : (
            <>
              <ImagePlus />
              添加图片
            </>
          )}
          <input
            disabled={loading}
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => {
              void images(Array.from(e.target.files || []))
              e.target.value = ''
            }}
          />
        </label>
      </div>
      <div className="stack tight">
        {options.map((o, i) => (
          <div className="candidate" key={i}>
            <span className="small muted">{String.fromCharCode(65 + i)}</span>
            {o.image && (
              <button
                className="remove-img"
                aria-label={'移除图片 ' + (i + 1)}
                onClick={() => change(i, { image: undefined })}
              >
                <img alt="" src={o.image} />
                <X />
              </button>
            )}
            <input
              aria-label={'选项 ' + (i + 1)}
              maxLength={120}
              disabled={loading}
              value={o.label}
              placeholder={o.image ? '图片说明（选填）' : '文字选项或图片说明'}
              onChange={(e) => change(i, { label: e.target.value })}
            />
            <button
              className="icon"
              aria-label={'删除选项 ' + (i + 1)}
              onClick={() => setOptions((a) => a.filter((_, k) => k !== i))}
              disabled={options.length <= 2 || loading}
            >
              <X />
            </button>
          </div>
        ))}
      </div>
      <div className="row between">
        <button
          className="text-link"
          disabled={options.length >= limit || loading}
          onClick={() => setOptions((o) => [...o, { label: '' }])}
        >
          <Plus />
          添加选项
        </button>
        <span className="small muted">
          {duel ? '每两项比一次，最多 6 项' : '随机排列，最多 10 项'} · 空项会跳过
        </span>
      </div>
      <Notice bad>{error}</Notice>
      <div className="two align-end">
        <Expiry value={ttl} change={setTTL} short={quick} />
        <label className="check">
          <input type="checkbox" checked={blind} onChange={(e) => b(e.target.checked)} />
          参与者投完才显示结果和留言
        </label>
      </div>
      <Create
        disabled={loading || candidates.length < 2}
        label="发起投票"
        job={{ kind: 'pick', ttl, title, data: { duel, blind, options: candidates } }}
        why="图片会压缩上传。每个浏览器可改投，适合非正式选择。"
      />
    </div>
  )
}
function Option({ o }: { o: Candidate }) {
  return (
    <>
      {o.image && <img alt={o.label} src={o.image} />}
      <span>{o.label}</span>
    </>
  )
}
export function PickRoom({ room, add, saving }: RoomProps) {
  const { duel, blind } = room.config
  const opts = room.config.options!,
    n = opts.length
  const mine = room.items.find((v) => v.mine)?.data
  const [editing, edit] = useState(false),
    [choice, select] = useState<number | null>(null),
    [comment, write] = useState('')
  const [rounds, play] = useState<number[]>([])
  const shuffle = useMemo(() => shuffled(opts.map((_, i) => i)), [opts.length])
  const games = useMemo(
    () => shuffled(pairs(n).map(([a, b], i) => ({ index: i, ids: shuffled([a, b]) }))),
    [n],
  )
  const ids = duel ? games[rounds.length]?.ids || [] : shuffle
  const canShow = !!mine || !blind || room.closed || room.admin
  const scores =
    room.scores ||
    ranking(
      n,
      room.items.map((v) => v.data),
    )
  const winner = scores.filter((r) => r.score === scores[0].score).map((r) => r.i)
  const messages = room.comments || room.items.map((e) => e.data.text).filter(Boolean)
  const [bad, setBad] = useState(false)
  const open = !room.closed && (!mine || editing)
  const votes = room.count * (duel ? n - 1 : 1)
  async function submit() {
    const order: number[] = []
    if (duel)
      games.forEach((g, i) => {
        order[g.index] = rounds[i]
      })
    const result = await add(
      duel ? { order, text: comment.trim() } : { choice: choice!, text: comment.trim() },
    )
    if (result) {
      edit(false)
      play([])
      select(null)
      write('')
    }
    setBad(!result)
  }
  return (
    <div className={'room-body ' + (open && canShow ? 'split' : 'medium')}>
      {open && (
        <section className="panel stack">
          <div className="row between">
            <h2>
              {duel
                ? rounds.length === games.length
                  ? '对决完成'
                  : '第 ' + (rounds.length + 1) + ' / ' + games.length + ' 轮'
                : '选择你喜欢的一个'}
            </h2>
            {blind && !mine && !room.admin && (
              <span className="tag muted small">
                <EyeOff size={16} />
                投后看结果
              </span>
            )}
          </div>
          {duel && rounds.length === games.length && (
            <div className="notice">
              <CheckCircle />
              已完成 {games.length} 轮，确认后提交。
            </div>
          )}
          {ids.length > 0 && (
            <div className="votes">
              {ids.map((i) => (
                <button
                  disabled={saving}
                  className="vote"
                  key={i}
                  aria-pressed={!duel && choice === i}
                  onClick={() => (duel ? play((r) => [...r, i]) : select(i))}
                >
                  <Option o={opts[i]} />
                  {!duel && choice === i && (
                    <i>
                      <Check size={18} />
                    </i>
                  )}
                </button>
              ))}
            </div>
          )}
          {duel && rounds.length > 0 && (
            <button className="text-link" onClick={() => play((r) => r.slice(0, -1))}>
              重选上一轮
            </button>
          )}
          {(!duel || rounds.length === games.length) && (
            <>
              <label className="field">
                匿名留言（选填，参与者可见）
                <textarea
                  rows={2}
                  maxLength={300}
                  value={comment}
                  placeholder="为什么偏爱它？"
                  onChange={(e) => write(e.target.value)}
                />
              </label>
              <button
                className="btn primary"
                disabled={saving || (!duel && choice === null)}
                onClick={submit}
              >
                {mine ? '更新选择' : '提交选择'}
              </button>
            </>
          )}
          {editing && (
            <button
              className="btn"
              onClick={() => {
                edit(false)
                play([])
              }}
            >
              取消修改
            </button>
          )}
          {bad && <Notice bad>提交未成功，请检查上方提示。</Notice>}
        </section>
      )}
      {canShow && (
        <section className="panel stack">
          <div className="row between">
            <h2>投票结果</h2>
            <span className="small muted">{room.count} 人参与</span>
          </div>
          {!room.count && <p className="muted">还没有人投票。</p>}
          {scores.map(({ i, score }) => {
            const pct = votes ? Math.round((score / votes) * 100) : 0
            return (
              <div key={i} className="score-row">
                {opts[i].image && <img alt={opts[i].label} src={opts[i].image} />}
                <div className="grow stack tight">
                  <div className="row between">
                    <b className="row">
                      {score > 0 && winner.includes(i) && <Trophy size={17} color="#b06a06" />}
                      {opts[i].label}
                    </b>
                    <span className="small">
                      {score} {duel ? '胜' : '票'} · {pct}%
                    </span>
                  </div>
                  <div className="meter">
                    <div style={{ width: pct + '%' }} />
                  </div>
                </div>
              </div>
            )
          })}
          {duel && <p className="muted small">按总胜场排序，百分比为该选项在所有对决中的胜率。</p>}
          {mine && !editing && (
            <div className="row between">
              <span className="tag small">
                <CheckCircle size={17} />
                {duel ? '已提交对决结果' : '你选了 ' + opts[mine.choice!].label}
              </span>
              {!room.closed && (
                <button
                  className="text-link"
                  onClick={() => {
                    edit(true)
                    select(mine.choice ?? null)
                    write(mine.text || '')
                    play([])
                  }}
                >
                  修改选择
                </button>
              )}
            </div>
          )}
          {!!messages.length && (
            <>
              <hr />
              <h3>匿名留言</h3>
              {messages.map((m, i) => (
                <div className="message pre" key={i}>
                  {m}
                </div>
              ))}
            </>
          )}
        </section>
      )}
    </div>
  )
}
