'use client'
import { useMemo, useState } from 'react'
import { CalendarPlus, Check, Minus, X, Plus, Globe2 } from 'lucide-react'
import { DAY } from '@/lib/common'
import { dateTime, save } from '@/lib/client'
import { calendar, recommendations } from '@/lib/results'
import { Create, Expiry, TaskTitle, Notice } from './ui'
import type { RoomProps } from './room'
function local(d: Date) {
  const n = new Date(+d - d.getTimezoneOffset() * 60000)
  return n.toISOString().slice(0, 16)
}
function tomorrow() {
  const d = new Date()
  d.setDate(d.getDate() + 1)
  d.setHours(19, 0, 0, 0)
  return local(d)
}
const zoneHere = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
export default function Schedule() {
  const [title, t] = useState(''),
    [start, s] = useState(tomorrow),
    [repeat, r] = useState(3),
    [length, d] = useState(60)
  const [times, setTimes] = useState<number[]>([]),
    [anonymous, anon] = useState(false),
    [ttl, setTTL] = useState(7 * DAY)
  const [err, problem] = useState('')
  const zone = zoneHere()
  function add() {
    const date = new Date(start)
    if (!Number.isFinite(+date) || +date < Date.now() || +date > Date.now() + 720 * DAY) {
      problem('请选择未来两年内的时间。')
      return
    }
    const more = Array.from({ length: repeat }, (_, index) => {
      const a = new Date(date)
      a.setDate(a.getDate() + index)
      return +a
    })
    const next = Array.from(new Set([...times, ...more])).sort((a, b) => a - b)
    if (next.length > 84) {
      problem('最多添加 84 个候选时段。')
      return
    }
    problem(next.length === times.length ? '候选中已包含这些时段。' : '')
    setTimes(next)
    date.setHours(date.getHours() + 1)
    s(local(date))
  }
  return (
    <div className="panel medium stack">
      <TaskTitle label="想约大家一起做什么？" placeholder="例如，周末一起吃饭" value={title} change={t} />
      <div className="row between">
        <h2>添加候选时段</h2>
        <span className="tag muted small">
          <Globe2 size={16} />
          本地时区 {zone}
        </span>
      </div>
      <div className="slot-maker">
        <label className="field">
          起始时间
          <input type="datetime-local" value={start} onChange={(e) => s(e.target.value)} />
        </label>
        <label className="field">
          重复
          <select value={repeat} onChange={(e) => r(+e.target.value)}>
            {[1, 2, 3, 5, 7, 14].map((n) => (
              <option key={n} value={n}>
                {n === 1 ? '仅这一天' : '连续 ' + n + ' 天'}
              </option>
            ))}
          </select>
        </label>
        <button className="btn" onClick={add}>
          <Plus />
          加入候选
        </button>
      </div>
      <Notice bad>{err}</Notice>
      {times.length ? (
        <div className="row">
          {times.map((v) => (
            <button
              className="chip"
              key={v}
              onClick={() => setTimes((tp) => tp.filter((i) => i !== v))}
              aria-label={'删除 ' + dateTime(v)}
            >
              {dateTime(v)}
              <X size={16} />
            </button>
          ))}
          <button className="text-link small" onClick={() => setTimes([])}>
            清空候选
          </button>
        </div>
      ) : (
        <div className="empty dashed">点击「加入候选」添加至少两个时间，可连续添加一周。</div>
      )}
      <div className="two">
        <label className="field">
          每次时长
          <select value={length} onChange={(e) => d(+e.target.value)}>
            {[15, 30, 45, 60, 90, 120, 180, 240].map((n) => (
              <option key={n} value={n}>
                {n} 分钟
              </option>
            ))}
          </select>
        </label>
        <Expiry value={ttl} change={setTTL} />
      </div>
      <label className="check">
        <input type="checkbox" checked={anonymous} onChange={(e) => anon(e.target.checked)} />
        匿名填写，只显示汇总和自己的选择
      </label>
      <Create
        job={{ kind: 'time', ttl, title, data: { times, zone, length, anonymous } }}
        disabled={times.length < 2}
        label="创建时间表"
        why={times.length + ' 个候选时段 · 参加者可以切换时区'}
      />
    </div>
  )
}
function labelTime(ms: number, zone: string, duration: number) {
  const f = new Intl.DateTimeFormat('zh-CN', {
    timeZone: zone,
    weekday: 'short',
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  })
  const tail = new Intl.DateTimeFormat('zh-CN', {
    timeZone: zone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  })
  const end = ms + duration * 60000
  const date = new Intl.DateTimeFormat('zh-CN', { timeZone: zone, month: 'numeric', day: 'numeric' })
  return f.format(ms) + ' – ' + (date.format(ms) === date.format(end) ? tail.format(end) : f.format(end))
}
const choices = ['不行', '勉强', '有空']
export function TimeRoom({ room, add, saving }: RoomProps) {
  const times = room.config.times!,
    length = room.config.length!,
    anon = room.config.anonymous
  const prev = room.items.find((i) => i.mine)?.data
  const [zone, z] = useState(zoneHere),
    [name, n] = useState(prev?.name || ''),
    [must, m] = useState(!!prev?.must)
  const [grades, set] = useState<number[]>(prev?.grades || times.map(() => 0))
  const [edited, change] = useState(!prev)
  const allZones = useMemo(
    () =>
      Array.from(
        new Set([
          zoneHere(),
          room.config.zone!,
          'UTC',
          ...(Intl.supportedValuesOf?.('timeZone') || [
            'Asia/Shanghai',
            'Asia/Tokyo',
            'Europe/Paris',
            'America/New_York',
          ]),
        ]),
      ),
    [room.config.zone],
  )
  const best =
    room.summary ||
    recommendations(
      times,
      room.items.map((i) => i.data),
    )
  const valid = best.filter((s) => s.blocked === 0 && s.score > 0)
  const describe = (time: number) => labelTime(time, zone, length)
  return (
    <div className="stack">
      <div className="row between">
        <div className="row">
          <Globe2 size={17} />
          显示时区
          <div>
            <select aria-label="显示时区" value={zone} onChange={(e) => z(e.target.value)}>
              {allZones.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </div>
        </div>
        <span className="muted small">
          发起时区 {room.config.zone} · 每次 {length} 分钟
        </span>
      </div>
      <div className="room-body split">
        <section className="panel stack">
          <div className="row between">
            <h2>我的空闲时间</h2>
            {prev && !edited && !room.closed && (
              <button className="text-link" onClick={() => change(true)}>
                修改时间
              </button>
            )}
          </div>
          {!room.closed && edited ? (
            <>
              {!anon && (
                <label className="field">
                  显示名称
                  <input
                    maxLength={24}
                    value={name}
                    onChange={(e) => n(e.target.value)}
                    placeholder="房间里的人都能看到"
                  />
                </label>
              )}
              <label className="check">
                <input type="checkbox" checked={must} onChange={(e) => m(e.target.checked)} />
                我是必到成员，我不行的时段不推荐
              </label>
              <div className="row between small">
                <span className="muted">初始全为「不行」</span>
                <div className="row">
                  <button className="text-link" onClick={() => set(times.map(() => 2))}>
                    全都有空
                  </button>
                  <button className="text-link" onClick={() => set(times.map(() => 0))}>
                    全都不行
                  </button>
                </div>
              </div>
              <div className="stack tight">
                {times.map((v, i) => (
                  <div className="slot" key={v}>
                    <span className="small">{describe(v)}</span>
                    <div className="availability" role="group" aria-label={describe(v)}>
                      {choices.map((label, g) => (
                        <button
                          className={'grade-' + g}
                          key={label}
                          aria-pressed={grades[i] === g}
                          onClick={() => set((old) => old.map((a, j) => (i === j ? g : a)))}
                        >
                          {g === 0 ? <X /> : g === 1 ? <Minus /> : <Check />}
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
              <button
                className="btn primary"
                disabled={saving || (!anon && !name.trim())}
                onClick={async () => {
                  if (await add({ grades, must, name: anon ? undefined : name.trim() })) change(false)
                }}
              >
                {prev ? '保存修改' : '提交空闲时间'}
              </button>
            </>
          ) : prev ? (
            <>
              {prev.must && <span className="small muted">你已标记为必到成员</span>}
              {times.map((v, i) => (
                <div className="row between" key={v}>
                  <span className="small">{describe(v)}</span>
                  <span className={'grade-view g' + prev.grades![i]}>{choices[prev.grades![i]]}</span>
                </div>
              ))}
            </>
          ) : (
            <p>已停止收集。</p>
          )}
        </section>
        <section className="panel stack">
          <div className="row between">
            <h2>推荐时间</h2>
            <span className="muted small">{room.count} 人已填写</span>
          </div>
          {!room.count ? (
            <p className="muted">收到大家的空闲时间后，最多推荐三个时段。</p>
          ) : !valid.length ? (
            <Notice>暂时没有可推荐的时间。请检查必到成员是否都能来。</Notice>
          ) : (
            valid.slice(0, 3).map(({ time, yes, maybe, no }) => (
              <div className="best" key={time}>
                <b>{describe(time)}</b>
                <span className="small muted">
                  {yes} 有空 · {maybe} 勉强 · {no} 不行
                </span>
                <button
                  className="text-link small"
                  onClick={() =>
                    save(
                      new Blob([calendar(time, length, room.title, room.id)], {
                        type: 'text/calendar;charset=utf-8',
                      }),
                      '约时间.ics',
                    )
                  }
                >
                  <CalendarPlus size={16} />
                  下载日历文件
                </button>
              </div>
            ))
          )}
          {!!room.count && (
            <>
              <hr />
              <h3>全部时段</h3>
              <div className="small muted">有空算 2 分，勉强算 1 分。必到成员不行的时段会被排除。</div>
              {best.map((slot) => (
                <details key={slot.time} className="time-summary">
                  <summary>
                    {describe(slot.time)}
                    <div className="small muted">
                      {slot.yes} 有空 · {slot.maybe} 勉强 · {slot.no} 不行{' '}
                      {slot.blocked ? ' · 必到缺席' : ''}
                    </div>
                  </summary>
                  {anon ? (
                    <p className="muted small">匿名收集，不展示姓名。</p>
                  ) : (
                    room.items.map((i) => (
                      <div key={i.id} className="row between small">
                        <span>
                          {i.data.name}
                          {i.data.must ? ' · 必到' : ''}
                        </span>
                        {choices[i.data.grades![slot.i]]}
                      </div>
                    ))
                  )}
                </details>
              ))}
            </>
          )}
        </section>
      </div>
    </div>
  )
}
