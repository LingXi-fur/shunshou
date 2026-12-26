'use client'
import './people.css'
import ResultImage from './result-image'
import { useMemo, useState } from 'react'
import { ListChecks, Users, Search, Shuffle, CheckCircle2, FileCheck2, Undo2 } from 'lucide-react'
import {
  source,
  parseSource,
  strictMatch,
  reconcile,
  type Source,
  type Matches,
  type Resolution,
} from '@/lib/roster'
import { NamesInput, CsvButton, LocalNote } from './name-source'
import { Copy, Modal, Notice } from './ui'
import Groups from './groups'

type Tab = 'roster' | 'groups'
const modelNames = '小林\n阿禾\n小夏\n可可\n小北\n小乔\n小安\n小宁'
const modelFiles =
  '小林_照片.jpg\n小夏_作业.pdf\n阿禾_照片.jpg\n小林_重交.jpg\n小乔_可可_拍摄计划.docx\n小安_照片.png\n小北_照片.jpg\n路人甲_照片.jpg'
type Report = ReturnType<typeof reconcile>
function Correction({
  report,
  row,
  close,
  apply,
}: {
  report: Report
  row: Resolution
  close: () => void
  apply: (key?: string) => void
}) {
  const [query, search] = useState('')
  const names = report.roster.filter((n) => n.name.toLowerCase().includes(query.toLowerCase().trim()))
  const suggestions = names.filter((n) => row.candidates.includes(n.key))
  const rest = names.filter((n) => !row.candidates.includes(n.key))
  return (
    <Modal title="确认这项属于谁" close={close}>
      <div className="stack">
        <p className="people-highlight">{row.raw}</p>
        <label className="field">
          从应交名单选择
          <input
            type="search"
            placeholder="输入姓名或学号"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <div className="correct-list">
          {suggestions.length > 0 && <b className="small muted">文件名里找到的标识</b>}
          {suggestions.map((n) => (
            <button type="button" className="btn chosen" key={n.key} onClick={() => apply(n.key)}>
              {n.name}
            </button>
          ))}
          {!!rest.length && <b className="small muted">其他成员</b>}
          {rest.slice(0, 60).map((n) => (
            <button type="button" className="btn" key={n.key} onClick={() => apply(n.key)}>
              {n.name}
            </button>
          ))}
          {!names.length && <p>没有匹配到名单成员。</p>}
          {rest.length > 60 && <p className="muted small">只展示前 60 项，请继续输入以缩小范围。</p>}
        </div>
        <div className="row">
          <button type="button" className="btn" onClick={() => apply('')}>
            记为名单外
          </button>
          {row.manual && (
            <button type="button" className="btn" onClick={() => apply()}>
              <Undo2 />
              撤销指定
            </button>
          )}
        </div>
      </div>
    </Modal>
  )
}
const labels = ['还缺', '已收到', '重复提交', '名单外', '待核对', '逐条查看'] as const
type Section = (typeof labels)[number]
function Results({
  report,
  override,
  forward,
}: {
  report: Report
  override: (i: number, key?: string) => void
  forward: (names: string[]) => void
}) {
  const [tab, setTab] = useState<Section | null>(null)
  const [query, setQuery] = useState('')
  const [exactKey, setExactKey] = useState<string | null>(null)
  const [cap, more] = useState(50)
  const [edit, select] = useState<Resolution | null>(null)
  const { roster, present, missing, repeats, extra, uncertain, duplicates, records } = report
  const active = tab || (uncertain.length ? '待核对' : missing.length ? '还缺' : '已收到')
  const counts = [
    missing.length,
    present.length,
    repeats.length,
    extra.length,
    uncertain.length,
    records.length,
  ]
  const change = (s: Section) => {
    setTab(s)
    setExactKey(null)
    setQuery('')
    more(50)
  }
  const selected =
    active === '还缺' ? missing : active === '重复提交' ? repeats : active === '已收到' ? present : []
  const detail =
    active === '待核对'
      ? uncertain
      : active === '名单外'
        ? records.filter((r) => r.key === '')
        : active === '逐条查看'
          ? records
          : []
  const search = query.trim().toLowerCase()
  const filtered = selected.filter((r) => r.name.toLowerCase().includes(search))
  const exact = active === '逐条查看' && exactKey !== null && report.byKey.get(exactKey) === query
  const matches = detail.filter((r) =>
    exact
      ? r.key === exactKey
      : (r.raw + ' ' + (report.byKey.get(r.key || '') || '')).toLowerCase().includes(search),
  )
  const total = matches.length + filtered.length
  const needReview = !!uncertain.length || !!duplicates.length
  const reminder = missing.length
    ? '还没收到 ' +
      missing.map((p) => p.name).join('、') +
      ' 的提交，共 ' +
      missing.length +
      ' 人。请抽空补交，已提交的同学请告诉我文件名，谢谢！'
    : ''
  const copied = [...filtered.map((n) => n.name), ...matches.map((n) => n.raw)].join('\n')
  return (
    <section className="panel stack people-results">
      <div className="row between">
        <h2>核对结果</h2>
        <span className="small muted" role="status">
          应交 {roster.length} 人，已收到 {present.length} 人
        </span>
      </div>
      <div className="roster-meter" aria-hidden="true">
        <i style={{ width: (100 * present.length) / Math.max(1, roster.length) + '%' }} />
      </div>
      {duplicates.length > 0 && (
        <Notice bad>
          应交名单有重复标识，已按同一人统计。请用学号或编号区分后再提醒。
          {duplicates
            .slice(0, 8)
            .map((n) => n.name + '（' + n.count + ' 次）')
            .join('、')}
        </Notice>
      )}
      {uncertain.length > 0 && (
        <Notice bad>
          有 {uncertain.length} 项同时匹配多人，暂未计入已收到。
          <button className="text-link" onClick={() => change('待核对')}>
            逐项确认
          </button>
        </Notice>
      )}
      {!missing.length && !needReview && (
        <div className="people-ok">
          <CheckCircle2 />
          名单里的 {roster.length} 人都已收到。
          {extra.length || repeats.length ? '仍有名单外或重复项，请核对。' : ''}
        </div>
      )}
      <div className="roster-counts">
        {labels.map((label, i) => (
          <button
            type="button"
            key={label}
            onClick={() => change(label)}
            aria-pressed={active === label}
          >
            <b>{counts[i]}</b>
            <span>{label}</span>
          </button>
        ))}
      </div>
      <div className="row between">
        <label className="people-search">
          <Search size={17} />
          <input
            type="search"
            value={query}
            placeholder="筛选当前结果"
            aria-label="筛选当前结果"
            onChange={(e) => {
              setExactKey(null)
              setQuery(e.target.value)
              more(50)
            }}
          />
        </label>
        <Copy className="btn" value={copied} label={search ? '复制筛选结果' : '复制这份名单'} />
      </div>
      {exact && (
        <div className="row between small">
          <span>仅显示已归给「{query}」的记录</span>
          <button type="button" className="text-link" onClick={() => change('逐条查看')}>
            显示全部记录
          </button>
        </div>
      )}
      {active === '名单外' && (
        <p className="muted small">
          共 {extra.length} 个不同的名单外标识，以下逐条列出。可手动指定成员。
        </p>
      )}
      {active === '重复提交' && (
        <p className="muted small">已收到的人中，有 {repeats.length} 人提交多次。点名字可查原始记录。</p>
      )}
      <div className="roster-lines">
        {filtered.slice(0, cap).map((p) => (
          <div className="roster-line" key={p.key}>
            {p.received ? (
              <button
                type="button"
                className="text-link"
                onClick={() => {
                  change('逐条查看')
                  setExactKey(p.key)
                  setQuery(p.name)
                }}
              >
                {p.name}
              </button>
            ) : (
              <span>{p.name}</span>
            )}
            <span className="small muted">{p.received ? p.received + ' 次' : '未收到'}</span>
          </div>
        ))}
        {matches.slice(0, cap).map((row) => (
          <div className="roster-line" key={row.index}>
            <span>
              {row.raw}
              <small>
                {report.status(row)}
                {row.key ? ' · ' + report.byKey.get(row.key) : ''}
                {row.manual ? ' · 已手动指定' : ''}
              </small>
            </span>
            <button className="text-link" type="button" onClick={() => select(row)}>
              {row.key === null ? '确认归属' : '改归属'}
            </button>
          </div>
        ))}
        {!total && <p className="muted small">{search ? '没有匹配的内容。' : '这里暂时没有记录。'}</p>}
        {total > cap && (
          <button className="text-link small" type="button" onClick={() => more(cap + 100)}>
            继续显示，剩余 {total - cap} 项
          </button>
        )}
      </div>
      <div className="actions">
        {missing.length > 0 && (
          <Copy className="btn primary" label="复制缺交提醒" value={needReview ? '' : reminder} />
        )}
        {missing.length > 0 && (
          <ResultImage
            label="缺交提醒图"
            disabled={needReview}
            make={() => ({
              kind: '缺交提醒',
              heading: '请记得补交',
              subtitle:
                '应交 ' +
                roster.length +
                ' 人 · 已收到 ' +
                present.length +
                ' 人 · 还缺 ' +
                missing.length +
                ' 人',
              rows: [
                { label: '还没收到以下成员的提交', text: missing.map((p) => p.name).join('　') },
                { label: '温馨提醒', text: '已提交的同学请告诉我文件名，谢谢！' },
              ],
            })}
          />
        )}
        <CsvButton rows={report.csvRows} file="名单核对" label="导出完整 CSV" />
        <button
          className="btn"
          disabled={needReview || !present.length}
          onClick={() => forward(present.map((n) => n.name))}
        >
          <Shuffle />
          用已收名单分组
        </button>
      </div>
      {edit && (
        <Correction
          row={edit}
          report={report}
          close={() => select(null)}
          apply={(key) => {
            override(edit.index, key)
            select(null)
            setTab('逐条查看')
            more(50)
            setQuery(edit.raw)
          }}
        />
      )}
    </section>
  )
}

function CheckList({ example, forward }: { example: boolean; forward: (names: string[]) => void }) {
  const [expected, left] = useState(() => source(example ? modelNames : ''))
  const [received, right] = useState(() => source(example ? modelFiles : '', example ? 'line' : 'auto'))
  const [filenames, setFiles] = useState(example)
  const [match, setMatch] = useState<Matches>(strictMatch)
  const [overrides, adjust] = useState(new Map<number, string>())
  const parsed = useMemo(() => parseSource(expected), [expected])
  const actual = useMemo(() => parseSource(received), [received])
  const report = useMemo(
    () => reconcile(parsed.values, actual.values, match, filenames, overrides),
    [parsed, actual, match, filenames, overrides],
  )
  const [pending, request] = useState<(() => void) | null>(null)
  function update(fn: () => void) {
    if (overrides.size) request(() => fn)
    else fn()
  }
  const loadDemo = () => {
    left(source(modelNames))
    right(source(modelFiles, 'line'))
    setFiles(true)
    adjust(new Map())
    setMatch(strictMatch)
  }
  const valid = !!parsed.values.length && !parsed.failure && !actual.failure
  return (
    <div className="stack">
      <div className="roster-duo">
        <div className="panel">
          <NamesInput
            title="应交名单"
            value={expected}
            update={(v) => update(() => left(v))}
            parsed={parsed}
            placeholder={'粘贴姓名或学号，一行一人\n也可直接从 Excel 复制多列'}
          />
        </div>
        <div className="panel">
          <NamesInput
            title="已交名单"
            value={received}
            update={(v, f) =>
              update(() => {
                right(v)
                setFiles(!!f)
              })
            }
            parsed={actual}
            allowFiles
            filenames={filenames}
            placeholder={'粘贴已交名单\n或拖入一批文件，只取文件名'}
          />
        </div>
      </div>
      <div className="row between match-options">
        <div className="row">
          <label className="check small">
            <input
              type="checkbox"
              checked={match.foldCase}
              onChange={(e) => {
                const v = e.target.checked
                update(() => setMatch({ ...match, foldCase: v }))
              }}
            />
            忽略大小写
          </label>
          <label className="check small">
            <input
              type="checkbox"
              checked={match.foldWidth}
              onChange={(e) => {
                const v = e.target.checked
                update(() => setMatch({ ...match, foldWidth: v }))
              }}
            />
            统一全半角及兼容字符
          </label>
        </div>
        <button
          type="button"
          className="text-link small"
          onClick={() => {
            if (expected.raw || received.raw) request(() => loadDemo)
            else loadDemo()
          }}
        >
          填入示例
        </button>
      </div>
      {valid ? (
        <Results
          report={report}
          override={(i, key) => {
            const next = new Map(overrides)
            if (key === undefined) next.delete(i)
            else next.set(i, key)
            adjust(next)
          }}
          forward={forward}
        />
      ) : (
        <div className="people-guide">
          <FileCheck2 />
          <div>
            <b>粘贴两份名单，自动核对</b>
            <p>默认保留学号开头的 0，只去掉两端空白。两边请选同一种标识，每份最多 5000 项。</p>
          </div>
        </div>
      )}
      {valid && !report.duplicates.length && (
        <div className="row between">
          <span className="small muted">也可以先安排分组，之后再核对提交情况。</span>
          <button
            type="button"
            className="text-link"
            onClick={() => forward(report.roster.map((p) => p.name))}
          >
            <Users />
            用全部 {report.roster.length} 人分组
          </button>
        </div>
      )}
      {pending && (
        <Modal title="确认修改名单" close={() => request(null)}>
          <div className="stack">
            <p>修改名单会清除手动指定的归属。填入示例也会替换原有输入。</p>
            <div className="row">
              <button className="btn" onClick={() => request(null)}>
                取消
              </button>
              <button
                className="btn primary"
                onClick={() => {
                  adjust(new Map())
                  pending()
                  request(null)
                }}
              >
                继续修改
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}

export default function Organize({
  mode,
  example = false,
  onMode,
}: {
  mode: Tab
  example?: boolean
  onMode?: (id: Tab) => void
}) {
  const [demoMode, switchDemo] = useState(mode)
  const show = onMode ? mode : demoMode
  const go = onMode || switchDemo
  const [seed, load] = useState<{ v: Source; version: number }>({
    v: source(example ? modelNames : ''),
    version: 0,
  })
  const [dirty, edited] = useState(false)
  const [pending, setPending] = useState<string[] | null>(null)
  const replace = (names: string[]) => {
    const format = names.some((name) => /[\t,，、;；]/.test(name)) ? 'line' : 'auto'
    load((prev) => ({ v: source(names.join('\n'), format), version: prev.version + 1 }))
    setPending(null)
    edited(true)
    go('groups')
  }
  return (
    <div className="stack people">
      <div className="row between">
        <div className="tabs">
          <button aria-pressed={show === 'roster'} onClick={() => go('roster')}>
            <ListChecks size={16} /> 名单核对
          </button>
          <button aria-pressed={show === 'groups'} onClick={() => go('groups')}>
            <Users size={16} /> 抽签分组
          </button>
        </div>
        <LocalNote>名单留在本页，离开前请导出结果。</LocalNote>
      </div>
      <div hidden={show !== 'roster'}>
        <CheckList example={example} forward={(names) => (dirty ? setPending(names) : replace(names))} />
      </div>
      <div hidden={show !== 'groups'}>
        <Groups key={seed.version} initial={seed.v} changed={() => edited(true)} />
      </div>
      {pending && (
        <Modal title="替换分组名单" close={() => setPending(null)}>
          <div className="stack">
            <p>使用这 {pending.length} 人会替换之前的分组名单，并清空已有的抽签和分组结果。</p>
            <div className="row">
              <button className="btn" onClick={() => setPending(null)}>
                取消
              </button>
              <button className="btn primary" onClick={() => replace(pending)}>
                确认替换
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}
