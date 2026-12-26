'use client'
import ResultImage from './result-image'
import { useMemo, useState } from 'react'
import {
  Shuffle,
  Dices,
  Undo2,
  Users,
  Ticket,
  RotateCcw,
  Pencil,
  Check,
  MoveHorizontal,
} from 'lucide-react'
import {
  indexNames,
  source,
  parseSource,
  planGroups,
  groupPages,
  makeGroups,
  drawNames,
  type TeamPlan,
  type Source,
} from '@/lib/roster'
import { fault } from '@/lib/client'
import { Copy, Notice, Modal } from './ui'
import { NamesInput, CsvButton } from './name-source'

type Arrangement = { rows: string[][]; leaders: string[]; stamp: string }
type Position = { row: number; cell: number }
const sample = '小林、阿禾、小夏、可可、小北、小乔、小安、小宁、海盐、青禾、小白'
function outline(sizes: number[]) {
  if (!sizes.length) return ''
  const n = Math.max(...sizes),
    min = Math.min(...sizes)
  return '共 ' + sizes.length + ' 组，每组 ' + (n === min ? n : min + '–' + n) + ' 人'
}
function describeTeams({ rows, leaders }: Arrangement) {
  return rows
    .map(
      (row, i) =>
        '第 ' +
        (i + 1) +
        ' 组（' +
        row.length +
        ' 人）\n' +
        row.map((s, j) => s + (!j && leaders[i] ? '（组长）' : '')).join('、'),
    )
    .join('\n\n')
}
function TeamOutput({ result, edit }: { result: Arrangement; edit: (rows: string[][]) => void }) {
  const { rows, leaders } = result
  const [picked, pick] = useState<Position | null>(null)
  const [swapping, toggle] = useState(false)
  const [last, setLast] = useState<string[][] | null>(null)
  const [page, go] = useState(0)
  const [filter, search] = useState('')
  const { pages, hits } = useMemo(() => groupPages(rows, filter), [rows, filter])
  const index = Math.min(page, Math.max(0, pages.length - 1))
  const shown = pages[index] || []
  function swap(row: number, cell: number) {
    if (!picked) {
      pick({ row, cell })
      return
    }
    if (picked.row === row && picked.cell === cell) {
      pick(null)
      return
    }
    const next = rows.slice()
    next[row] = rows[row].slice()
    if (row !== picked.row) next[picked.row] = rows[picked.row].slice()
    next[row][cell] = rows[picked.row][picked.cell]
    next[picked.row][picked.cell] = rows[row][cell]
    setLast(rows)
    pick(null)
    edit(next)
  }
  const csv = () => [
    ['分组', '组内序号', '成员', '身份'],
    ...rows.flatMap((team, i) =>
      team.map((m, j) => [String(i + 1), String(j + 1), m, j === 0 && leaders[i] ? '组长' : '成员']),
    ),
  ]
  return (
    <section className="panel stack">
      <div className="row between">
        <div>
          <h2>分组结果</h2>
          <p className="small muted">{outline(rows.map((r) => r.length))}</p>
        </div>
        <div className="actions">
          <button
            type="button"
            className="btn"
            aria-pressed={swapping}
            onClick={() => {
              toggle(!swapping)
              pick(null)
            }}
          >
            {swapping ? <Check /> : <MoveHorizontal />}
            {swapping ? '完成换人' : '手动换人'}
          </button>
          <Copy value={() => describeTeams(result)} label="复制分组" />
          <ResultImage
            label="分组图"
            make={() => ({
              kind: '分组结果',
              heading: '分组名单',
              subtitle: rows.flat().length + ' 人 · ' + outline(rows.map((r) => r.length)),
              rows: rows.map((r, i) => ({
                label: '第 ' + (i + 1) + ' 组 · ' + r.length + ' 人',
                text: r.map((name, j) => name + (j === 0 && leaders[i] ? '（组长）' : '')).join('　'),
              })),
            })}
          />
          <CsvButton rows={csv} file="分组结果" />
        </div>
      </div>
      {swapping && (
        <div className="row between">
          <p className="small">
            {picked
              ? '已选「' + rows[picked.row][picked.cell] + '」，再点一位成员交换位置。'
              : '依次点两位成员即可互换，固定的组长不会移动。'}
          </p>
          {last && (
            <button
              className="text-link small"
              onClick={() => {
                edit(last)
                pick(null)
                setLast(null)
              }}
            >
              <Undo2 />
              撤销换人
            </button>
          )}
        </div>
      )}
      {(filter || pages.length > 1) && (
        <div className="row between">
          <label className="field">
            <input
              type="search"
              aria-label="在全部组中查找"
              placeholder="在全部组中查找成员"
              value={filter}
              onChange={(e) => {
                search(e.target.value)
                go(0)
              }}
            />
          </label>
          <span className="small muted" role="status">
            {filter ? '找到 ' + hits + ' 人。' : ''}复制和导出包含全部成员。
          </span>
          {pages.length > 1 && (
            <div className="row">
              <button className="btn" disabled={!index} onClick={() => go(index - 1)}>
                上一页
              </button>
              <span className="small">
                {index + 1} / {pages.length}
              </span>
              <button
                className="btn"
                disabled={index + 1 === pages.length}
                onClick={() => go(index + 1)}
              >
                下一页
              </button>
            </div>
          )}
        </div>
      )}
      <div className="team-grid">
        {shown.map(({ row: i, offset, count, cells }) => (
          <div key={i} className="team-card">
            <div className="row between">
              <b>第 {i + 1} 组</b>
              <small>
                {!cells && count < rows[i].length ? offset + 1 + '–' + (offset + count) + ' / ' : ''}
                {rows[i].length} 人
              </small>
            </div>
            <div className="team-people">
              {Array.from({ length: count }, (_, position) => {
                const j = cells?.[offset + position] ?? offset + position
                const name = rows[i][j]
                return swapping && (j !== 0 || !leaders[i]) ? (
                  <button
                    type="button"
                    className="team-member"
                    key={name}
                    aria-pressed={picked?.row === i && picked.cell === j}
                    onClick={() => swap(i, j)}
                  >
                    {name}
                  </button>
                ) : (
                  <span key={name} className={'team-member' + (!j && leaders[i] ? ' leader' : '')}>
                    {name}
                    {!j && leaders[i] ? ' · 组长' : ''}
                  </span>
                )
              })}
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}
export default function Groups({ initial, changed }: { initial: Source; changed: () => void }) {
  const [input, change] = useState(initial)
  const [ignore, ack] = useState(false)
  const [mode, choose] = useState<'teams' | 'draw'>('teams')
  const [style, setStyle] = useState<'teams' | 'size'>('teams')
  const [number, setNumber] = useState('2')
  const [captains, write] = useState('')
  const [arranged, arrange] = useState<Arrangement | null>(null)
  const [version, fresh] = useState(0)
  const [count, setCount] = useState('1')
  const [rounds, setRounds] = useState<string[][]>([])
  const [offset, browse] = useState(0)
  const [showNames, expand] = useState(false)
  const [failure, error] = useState('')
  const [clearing, ask] = useState<'all' | 'draw' | null>(null)
  const parsed = useMemo(() => parseSource(input), [input])
  const indexed = useMemo(() => indexNames(parsed.values), [parsed])
  const names = useMemo(() => indexed.map((p) => p.name), [indexed])
  const duplicates = useMemo(() => indexed.filter((p) => p.count > 1), [indexed])
  const ready = names.length > 0 && (!duplicates.length || ignore) && !parsed.failure
  const locked = !!arranged || !!rounds.length
  const left = names.length - rounds.reduce((a, b) => a + b.length, 0)
  const onePerLine = names.some((name) => /[\t,，、;；]/.test(name))
  const leaders = parseSource(source(captains, onePerLine ? 'line' : 'auto'))
  const plan: TeamPlan = {
    mode: style,
    number: /^\d+$/.test(number) ? Number(number) : 0,
    leaders: leaders.values,
  }
  const stamp = JSON.stringify(plan)
  let preview = '',
    message = ''
  if (ready && mode === 'teams') {
    try {
      if (leaders.failure) throw new Error(leaders.failure)
      preview = outline(planGroups(names, plan))
    } catch (e) {
      message = fault(e)
    }
  }
  const drawCount = /^\d+$/.test(count) ? Number(count) : 0
  function divide() {
    if (!ready || message) return
    try {
      arrange({ rows: makeGroups(names, plan), leaders: plan.leaders, stamp })
      changed()
      fresh((v) => v + 1)
      error('')
    } catch (e) {
      error(fault(e))
    }
  }
  function draw() {
    if (!ready) return
    try {
      const next = drawNames(names, rounds, drawCount)
      browse(0)
      setRounds([...rounds, next])
      changed()
      error('')
      const remain = left - next.length
      if (remain && remain < drawCount) setCount(String(remain))
    } catch (e) {
      error(fault(e))
    }
  }
  function update(v: Source) {
    change(v)
    changed()
    ack(false)
    error('')
  }
  const last = rounds.at(-1)
  const roundCsv = () => [
    ['轮次', '顺序', '中签成员'],
    ...rounds.flatMap((r, i) => r.map((name, j) => [String(i + 1), String(j + 1), name])),
  ]
  const end = Math.max(0, rounds.length - offset)
  const start = Math.max(0, end - 25)
  const history = () => rounds.map((r, i) => '第 ' + (i + 1) + ' 轮　' + r.join('、')).join('\n')
  return (
    <div className="stack">
      <div className="roster-duo">
        <section className="panel stack">
          {locked ? (
            <div className="stack">
              <div className="row between">
                <h2>参与名单 · {names.length} 人</h2>
                <button className="text-link small" onClick={() => ask('all')}>
                  <Pencil />
                  修改名单
                </button>
              </div>
              <div className="group-preview">
                {names.slice(0, 24).map((n) => (
                  <span className="team-member" key={n}>
                    {n}
                  </span>
                ))}
              </div>
              {names.length > 24 && (
                <button className="text-link" onClick={() => expand(true)}>
                  查看完整名单（{names.length} 人）
                </button>
              )}
              {showNames && (
                <Modal title="完整名单" close={() => expand(false)}>
                  <textarea rows={12} readOnly aria-label="全部参与成员" value={names.join('\n')} />
                  <Copy label="复制全部成员" value={() => names.join('\n')} />
                </Modal>
              )}
              <p className="muted small">已有结果，名单暂时锁定。分组与抽签互不影响。</p>
            </div>
          ) : (
            <>
              <NamesInput
                title="参与名单"
                value={input}
                update={update}
                parsed={parsed}
                placeholder={'粘贴姓名、昵称或编号\n一行一人，也可以用逗号隔开'}
              />
              {!!duplicates.length && (
                <div className="people-confirm">
                  <p>
                    有重复标识　
                    {duplicates
                      .slice(0, 6)
                      .map((p) => p.name + ' × ' + p.count)
                      .join('、')}
                    。同名不同人请先加编号。
                  </p>
                  <label className="check">
                    <input type="checkbox" checked={ignore} onChange={(e) => ack(e.target.checked)} />
                    每个标识只参与一次，共 {names.length} 人
                  </label>
                </div>
              )}
              {!input.raw && (
                <button className="text-link" onClick={() => update(source(sample))}>
                  试试 11 人名单
                </button>
              )}
            </>
          )}
        </section>
        <section className="panel stack">
          <div className="tabs group-switch">
            <button
              aria-pressed={mode === 'teams'}
              onClick={() => {
                choose('teams')
                error('')
              }}
            >
              <Users size={17} /> 随机分组
            </button>
            <button
              aria-pressed={mode === 'draw'}
              onClick={() => {
                choose('draw')
                error('')
              }}
            >
              <Ticket size={17} /> 不重复抽签
            </button>
          </div>
          {mode === 'teams' ? (
            <>
              <div className="split-two">
                <label className="field">
                  分组方式
                  <select value={style} onChange={(e) => setStyle(e.target.value as 'teams' | 'size')}>
                    <option value="teams">按组数平分</option>
                    <option value="size">限制每组人数</option>
                  </select>
                </label>
                <label className="field">
                  {style === 'teams' ? '分成几组' : '每组最多几人'}
                  <input
                    inputMode="numeric"
                    value={number}
                    onChange={(e) => setNumber(e.target.value)}
                  />
                </label>
              </div>
              <label className="field">
                固定组长（选填）
                <textarea
                  rows={2}
                  value={captains}
                  onChange={(e) => write(e.target.value)}
                  placeholder={
                    onePerLine
                      ? '名单中含有分隔符，组长请每行一位'
                      : '依次放入各组，每行一个或用逗号隔开'
                  }
                />
              </label>
              <p className="small muted">{preview || '人数尽量均衡，多出的人随机分到不同组。'}</p>
              <Notice bad>{message}</Notice>
              <button className="btn primary" disabled={!ready || !!message} onClick={divide}>
                <Shuffle />
                {arranged ? '重新分组' : '开始分组'}
              </button>
              {arranged && arranged.stamp !== stamp && (
                <Notice>设置已改变，点「重新分组」后才会更新下方结果。</Notice>
              )}
            </>
          ) : (
            <>
              <div className="people-hero">
                <span>{last ? '第 ' + rounds.length + ' 轮中签' : '本轮候选'}</span>
                <strong aria-live="polite">
                  {last
                    ? last.slice(0, 14).join('、') +
                      (last.length > 14 ? ' 等 ' + last.length + ' 人' : '')
                    : names.length + ' 人'}
                </strong>
                <span>还剩 {left} 人</span>
              </div>
              <label className="field">
                本轮抽几人
                <input inputMode="numeric" value={count} onChange={(e) => setCount(e.target.value)} />
              </label>
              {ready && left > 0 && (!drawCount || drawCount > left) && (
                <p className="red small">请填 1 到 {left} 之间的整数。</p>
              )}
              <button
                className="btn primary"
                disabled={!ready || !left || drawCount < 1 || drawCount > left}
                onClick={draw}
              >
                <Dices />
                {!left && ready ? '已经抽完' : rounds.length ? '抽下一轮' : '开始抽签'}
              </button>
              <p className="small muted">每轮从剩余名单中随机抽取。适合日常活动，结果只保存在本页。</p>
            </>
          )}
          <Notice bad>{failure}</Notice>
        </section>
      </div>
      {mode === 'teams' && arranged && (
        <TeamOutput key={version} result={arranged} edit={(rows) => arrange({ ...arranged, rows })} />
      )}
      {mode === 'draw' && last && (
        <section className="panel stack">
          <div className="row between">
            <h2>抽签记录</h2>
            <div className="row">
              <Copy label="复制本轮" value={() => last.join('\n')} />
              <Copy label="复制全部轮次" value={history} />
              <ResultImage
                label="抽签结果图"
                make={() => ({
                  kind: '抽签结果',
                  heading: '本次中签名单',
                  subtitle:
                    rounds.length + ' 轮 · 已抽 ' + (names.length - left) + ' 人 · 还剩 ' + left + ' 人',
                  rows: rounds.map((row, i) => ({
                    label: '第 ' + (i + 1) + ' 轮 · ' + row.length + ' 人',
                    text: row.join('　'),
                  })),
                })}
              />
              <CsvButton rows={roundCsv} file="抽签记录" />
            </div>
          </div>
          {rounds.length > 25 && (
            <div className="row between">
              <button className="btn" disabled={offset === 0} onClick={() => browse(offset - 25)}>
                较新轮次
              </button>
              <span className="small">
                第 {start + 1}–{end} 轮
              </span>
              <button className="btn" disabled={!start} onClick={() => browse(offset + 25)}>
                更早轮次
              </button>
            </div>
          )}
          <div className="draw-history">
            {rounds
              .slice(start, end)
              .map((r, i) => (
                <div key={start + i}>
                  <b>第 {start + i + 1} 轮</b>
                  <span>{r.join('、')}</span>
                </div>
              ))
              .reverse()}
          </div>
          <div className="row between">
            <button
              className="text-link"
              onClick={() => {
                browse(0)
                setCount(String(last.length))
                setRounds(rounds.slice(0, -1))
                error('')
              }}
            >
              <Undo2 />
              撤销上一轮
            </button>
            <button className="text-link muted" onClick={() => ask('draw')}>
              <RotateCcw />
              重新抽签
            </button>
          </div>
        </section>
      )}
      {clearing && (
        <Modal title={clearing === 'all' ? '修改参与名单' : '重新抽签'} close={() => ask(null)}>
          <div className="stack">
            <p>
              {clearing === 'all'
                ? '继续将清空分组与抽签结果，保留原始名单供修改。'
                : '继续将清空抽签记录。所有人都可以再次中签，分组不变。'}
            </p>
            <div className="row">
              <button className="btn" onClick={() => ask(null)}>
                取消
              </button>
              <button
                className="btn primary"
                onClick={() => {
                  if (clearing === 'all') arrange(null)
                  setRounds([])
                  error('')
                  ask(null)
                }}
              >
                确认清空结果
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}
