'use client'
import './people.css'
import ResultImage from './result-image'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Coins,
  FileUp,
  Wallet,
  NotebookPen,
  Download,
  CheckCircle2,
  Plus,
  Pencil,
  Trash2,
  Undo2,
  UserPlus,
  ReceiptText,
} from 'lucide-react'
import {
  money,
  calculate,
  validateBook,
  addPerson,
  removePerson,
  nextId,
  upsert,
  restore,
  backup,
  sampleBook,
  modeLabel,
  maxEntries,
  type Book,
  type Entry,
  type Expense,
  type Payment,
} from '@/lib/bills'
import { source, parseSource } from '@/lib/roster'
import { save, fault } from '@/lib/client'
import { safeName } from '@/lib/common'
import { Notice, Copy, Modal } from './ui'
import BillEntry from './bill-entry'
import { NamesInput, CsvButton, LocalNote } from './name-source'

function NewBook({ open }: { open: (b: Book) => void }) {
  const [title, name] = useState('')
  const [list, update] = useState(source())
  const [message, error] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const parsed = parseSource(list)
  const [loading, reading] = useState(false)
  async function load(file?: File) {
    if (!file) return
    reading(true)
    error('')
    try {
      if (!/\.json$/i.test(file.name) || file.size > 1024 * 1024)
        throw new Error('请选择顺手铺导出的 1 MB 以内的 JSON 账本。')
      open(restore(await file.text()))
    } catch (e) {
      error(fault(e))
      reading(false)
    }
  }
  return (
    <div className="roster-duo start-bill">
      <div className="panel stack">
        <label className="field">
          账本名称
          <input
            autoComplete="off"
            maxLength={36}
            value={title}
            onChange={(e) => name(e.target.value)}
            placeholder="例如，周末出游"
          />
        </label>
        <NamesInput
          title="一起分账的人"
          value={list}
          update={(v) => {
            update(v)
            error('')
          }}
          parsed={parsed}
          placeholder="小林、阿禾、小夏、可可"
          small
        />
        <p className="muted small">2 至 40 人。用逗号或换行分开，同名请加编号。</p>
        <Notice bad>{message}</Notice>
        <div className="actions">
          <button
            className="btn primary"
            disabled={loading || !!parsed.failure || !parsed.values.length}
            onClick={() => {
              try {
                open(
                  validateBook({ title: title.trim() || '我的账本', names: parsed.values, entries: [] }),
                )
              } catch (e) {
                error(fault(e))
              }
            }}
          >
            <Plus />
            创建账本
          </button>
          <input
            ref={input}
            aria-label="选择账本文件"
            type="file"
            hidden
            accept=".json"
            onChange={(e) => {
              void load(e.target.files?.[0])
              e.target.value = ''
            }}
          />
          <button
            type="button"
            disabled={loading}
            className="btn"
            onClick={() => input.current?.click()}
          >
            <FileUp />
            {loading ? '正在恢复…' : '导入账本'}
          </button>
        </div>
      </div>
      <section className="bill-sample panel stack">
        <div className="row between">
          <h2>周末出游</h2>
          <span className="tag">4 人示例</span>
        </div>
        <div className="bill-ticket">
          <div>
            <span>小林付午餐 · 4 人均分</span>
            <b>¥236.00</b>
          </div>
          <div>
            <span>阿禾付车费 · 3 人乘车</span>
            <b>¥46.50</b>
          </div>
          <div>
            <span>小夏付饮料 · 按份数</span>
            <b>¥40.00</b>
          </div>
          <div>
            <span>总支出</span>
            <strong>¥322.50</strong>
          </div>
        </div>
        <p>小林没打车，阿禾点了两杯。试着改一笔，看看最后谁该转给谁。</p>
        <button className="btn" disabled={loading} onClick={() => open(sampleBook())}>
          试试这本示例账
        </button>
        <p className="muted small">所有金额以人民币元计。只做计算，不收款、不发起转账。</p>
      </section>
    </div>
  )
}
function Members({
  initial,
  done,
  close,
}: {
  initial: Book
  done: (book: Book) => void
  close: () => void
}) {
  const [draft, edit] = useState(initial)
  const [extra, write] = useState('')
  const [warning, error] = useState('')
  const add = () => addPerson(draft, extra)
  function apply(run: () => void) {
    try {
      error('')
      run()
    } catch (e) {
      error(fault(e))
    }
  }
  return (
    <div className="stack">
      <label className="field">
        账本名称
        <input
          autoComplete="off"
          maxLength={36}
          value={draft.title}
          onChange={(e) => edit({ ...draft, title: e.target.value })}
        />
      </label>
      <p className="small muted">
        改名只修改显示名称。新增成员不参与旧支出。已有账目的成员需先处理相关记录再移除。
      </p>
      <div className="bill-edit-names">
        {draft.names.map((name, i) => (
          <div className="row" key={i}>
            <input
              className="grow"
              autoComplete="off"
              aria-label={'成员 ' + (i + 1)}
              maxLength={24}
              value={name}
              onChange={(e) =>
                edit({ ...draft, names: draft.names.map((n, j) => (i === j ? e.target.value : n)) })
              }
            />
            <button
              className="icon"
              disabled={draft.names.length <= 2}
              aria-label={'移除成员 ' + name}
              onClick={() => apply(() => edit(removePerson(draft, i)))}
            >
              <Trash2 />
            </button>
          </div>
        ))}
      </div>
      <div className="row">
        <input
          className="grow"
          autoComplete="off"
          aria-label="新成员"
          value={extra}
          maxLength={24}
          onChange={(e) => write(e.target.value)}
          placeholder="新成员昵称"
        />
        <button
          className="btn"
          disabled={!extra.trim()}
          onClick={() =>
            apply(() => {
              edit(add())
              write('')
            })
          }
        >
          <UserPlus />
          加入
        </button>
      </div>
      <Notice bad>{warning}</Notice>
      <div className="actions">
        <button className="btn" onClick={close}>
          取消
        </button>
        <button
          className="btn primary"
          onClick={() => apply(() => done(validateBook(extra.trim() ? add() : draft)))}
        >
          保存成员
        </button>
      </div>
    </div>
  )
}
function Portions({ item: e, names, shares }: { item: Expense; names: string[]; shares: number[] }) {
  const [expanded, toggle] = useState(false)
  return (
    <details onToggle={(event) => toggle(event.currentTarget.open)}>
      <summary>查看 {e.parts.filter(Boolean).length} 人分摊</summary>
      {expanded && (
        <div className="bill-portions">
          {shares.map((amount, i) =>
            e.parts[i] > 0 ? (
              <span key={i}>
                {names[i]}
                {e.mode === 'shares' ? '（' + e.parts[i] / 100 + ' 份）' : ''} ¥{money(amount)}
              </span>
            ) : null,
          )}
        </div>
      )}
    </details>
  )
}

const rowsPerPage = 20
type DialogState = { edit?: Entry; pay?: Payment } | 'members' | 'leave' | null
type Guard = { onUnsaved?: (dirty: boolean) => void }
function Ledger({ initial, leave, onUnsaved }: { initial: Book; leave: () => void } & Guard) {
  const [book, update] = useState(initial)
  const [lastExport, remember] = useState(initial)
  const dirty = book !== lastExport
  useEffect(() => {
    if (!dirty) return
    const warnOnClose = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = true
    }
    onUnsaved?.(true)
    window.addEventListener('beforeunload', warnOnClose)
    return () => {
      onUnsaved?.(false)
      window.removeEventListener('beforeunload', warnOnClose)
    }
  }, [dirty, onUnsaved])
  const [prev, undo] = useState<{ book: Book; reason: string } | null>(null)
  const [dialog, open] = useState<DialogState>(null)
  const [error, warn] = useState('')
  const [filter, show] = useState('all')
  const [note, tell] = useState('')
  const [offset, go] = useState(0)
  const [keyword, search] = useState('')
  const result = useMemo(() => calculate(book), [book])
  const atLimit = book.entries.length >= maxEntries
  const log = useMemo(() => {
    const q = keyword.trim().toLowerCase()
    return result.details
      .filter(({ item }) => {
        if (filter !== 'all' && (item.mode === 'transfer') !== (filter === 'payments')) return false
        if (!q) return true
        const fields = [item.memo, book.names[item.payer], money(item.cents)]
        if (item.mode === 'transfer') fields.push(book.names[item.recipient])
        return fields.some((v) => v.toLowerCase().includes(q))
      })
      .reverse()
  }, [keyword, filter, result, book.names])
  const lastPage = Math.max(0, Math.ceil(log.length / rowsPerPage) - 1)
  const page = Math.min(offset, lastPage)
  const resetList = () => {
    go(0)
    show('all')
    search('')
  }
  const close = () => {
    open(null)
    warn('')
  }
  function commit(next: Book, reason: string) {
    undo({ book, reason })
    update(next)
    close()
    tell('')
  }
  function record(item: Entry) {
    try {
      commit(
        upsert(book, item),
        book.entries.some((e) => e.id === item.id)
          ? '修改'
          : item.mode === 'transfer'
            ? '登记转账'
            : '记账',
      )
      resetList()
    } catch (e) {
      warn(fault(e))
    }
  }
  const download = () => {
    save(
      new Blob([backup(book)], { type: 'application/json' }),
      safeName(book.title) + '-顺手铺账本.json',
    )
    remember(book)
    tell('已请求下载 JSON 账本。请确认文件已保存，之后可在「导入账本」恢复。')
  }
  return (
    <div className="stack">
      <section className="panel stack bill-overview">
        <div className="row between">
          <div className="row">
            <h2>{book.title}</h2>
            {dirty && (
              <span className="tag small" role="status">
                有改动，记得保存账本
              </span>
            )}
            <button className="text-link small" onClick={() => open('members')}>
              <Pencil />
              管理成员
            </button>
          </div>
          <button className="btn primary" disabled={atLimit} onClick={() => open({})}>
            <Plus />
            记一笔
          </button>
        </div>
        <div className="bill-total">
          <div>
            <span>总支出 · {result.expenses} 笔</span>
            <strong>¥{money(result.total)}</strong>
          </div>
          <div>
            <span>参与人数</span>
            <strong>{book.names.length} 人</strong>
          </div>
          <div>
            <span>还需转账</span>
            <strong>{result.payments.length} 笔</strong>
          </div>
        </div>
        <div className="actions">
          <button className="btn" onClick={download}>
            <Download />
            保存账本
          </button>
          <CsvButton
            rows={() => result.csv}
            file={safeName(book.title) + '-分账明细'}
            label="导出明细 CSV"
          />
          <button className="text-link small" onClick={() => open('leave')}>
            切换账本
          </button>
          {prev && (
            <button
              type="button"
              className="text-link small"
              onClick={() => {
                update(prev.book)
                undo(null)
                resetList()
                tell('')
              }}
            >
              <Undo2 />
              撤销{prev.reason}
            </button>
          )}
        </div>
        <Notice>{note}</Notice>
        {atLimit && <Notice bad>已达 300 笔记录。建议先导出备份，再另外开一本。</Notice>}
      </section>
      <div className="bill-panels">
        <section className="panel stack bill-payouts">
          <div className="row between">
            <h2>谁付给谁</h2>
            <div className="row">
              <Copy value={book.entries.length ? result.summary : ''} label="复制结算单" />
              <ResultImage
                label="结算图"
                disabled={!book.entries.length}
                make={() => ({
                  kind: 'AA 分账',
                  heading: book.title,
                  subtitle:
                    book.names.length +
                    ' 人 · 合计 ¥' +
                    money(result.total) +
                    ' · ' +
                    (result.payments.length ? '还需 ' + result.payments.length + ' 笔转账' : '已结清'),
                  rows: [
                    ...result.payments.map((p, i) => ({
                      label: '待转账 ' + (i + 1),
                      text: book.names[p.from] + ' 付给 ' + book.names[p.to],
                      amount: '¥' + money(p.cents),
                    })),
                    ...result.people.map((p) => ({
                      label: '垫付 ¥' + money(p.paid) + '　应摊 ¥' + money(p.owed),
                      text: p.name,
                      amount: p.balance
                        ? (p.balance > 0 ? '应收 ¥' : '应付 ¥') + money(Math.abs(p.balance))
                        : '已平',
                    })),
                  ],
                })}
              />
            </div>
          </div>
          {!book.entries.length ? (
            <div className="people-guide">
              <NotebookPen />
              <div>
                <b>先记下一笔支出</b>
                <p>选择垫付人，再勾选要参与这笔消费的人。</p>
              </div>
            </div>
          ) : !result.payments.length ? (
            <div className="people-ok">
              <CheckCircle2 />
              已结清，大家都不用再转钱了。
            </div>
          ) : (
            <>
              <div className="pay-list">
                {result.payments.map((p) => (
                  <div className="pay-line" key={p.from + '-' + p.to}>
                    <div>
                      <b>{book.names[p.from]}</b> 付给 <b>{book.names[p.to]}</b>
                    </div>
                    <strong>¥{money(p.cents)}</strong>
                    <button
                      type="button"
                      className="text-link small"
                      disabled={atLimit}
                      onClick={() => open({ pay: p })}
                      aria-label={'记录' + book.names[p.from] + '已转给' + book.names[p.to]}
                    >
                      记为已转
                    </button>
                  </div>
                ))}
              </div>
              <p className="small muted">
                按每人的净额合并结算，收款人可能和垫付某一笔的人不同。已转部分可以改金额再登记。
              </p>
            </>
          )}
        </section>
        <section className="panel stack">
          <h2>每个人的账</h2>
          <div className="people-table-scroll">
            <table className="people-table">
              <thead>
                <tr>
                  <th>成员</th>
                  <th>垫付</th>
                  <th>应摊</th>
                  <th>余额</th>
                </tr>
              </thead>
              <tbody>
                {result.people.map((p) => (
                  <tr key={p.index}>
                    <td>
                      {p.name}
                      {(p.sent > 0 || p.received > 0) && (
                        <small>
                          {p.sent ? '转出 ' + money(p.sent) + ' ' : ''}
                          {p.received ? '收到 ' + money(p.received) : ''}
                        </small>
                      )}
                    </td>
                    <td>{money(p.paid)}</td>
                    <td>{money(p.owed)}</td>
                    <td className={p.balance > 0 ? 'plus' : p.balance < 0 ? 'less' : 'muted'}>
                      {p.balance === 0
                        ? '已平'
                        : (p.balance > 0 ? '收 ' : '付 ') + money(Math.abs(p.balance))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="muted small">单位为元，余额已扣除登记过的转账。</p>
        </section>
      </div>
      {book.entries.length > 0 && (
        <section className="panel stack">
          <div className="row between">
            <h2>收支明细</h2>
            <div className="tabs">
              {[
                ['all', '全部'],
                ['costs', '支出'],
                ['payments', '转账'],
              ].map(([key, label]) => (
                <button
                  type="button"
                  key={key}
                  aria-pressed={filter === key}
                  onClick={() => {
                    show(key)
                    go(0)
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          {(book.entries.length > rowsPerPage || keyword) && (
            <div className="row between">
              <input
                type="search"
                aria-label="搜索收支明细"
                placeholder="搜索备注、付款人、收款人或金额"
                value={keyword}
                onChange={(event) => {
                  search(event.target.value)
                  go(0)
                }}
              />
              <span className="muted small" role="status">
                共 {log.length} 笔，导出包含完整账本
              </span>
              {lastPage > 0 && (
                <div className="row">
                  <button className="btn" onClick={() => go(page - 1)} disabled={!page}>
                    上一页
                  </button>
                  <span className="small">
                    第 {page + 1} / {lastPage + 1} 页
                  </span>
                  <button className="btn" onClick={() => go(page + 1)} disabled={page === lastPage}>
                    下一页
                  </button>
                </div>
              )}
            </div>
          )}
          <div className="bill-log">
            {log.slice(page * rowsPerPage, (page + 1) * rowsPerPage).map(({ item: e, shares }) => (
              <div key={e.id} className="bill-log-line">
                <span className={'bill-glyph' + (e.mode === 'transfer' ? ' paid' : '')}>
                  {e.mode === 'transfer' ? <Wallet size={18} /> : <ReceiptText size={18} />}
                </span>
                <div className="bill-log-text">
                  <b>{e.memo}</b>
                  <p>
                    {book.names[e.payer]}
                    {e.mode === 'transfer'
                      ? ' 已转给 ' + book.names[e.recipient]
                      : ' 垫付 · ' + modeLabel[e.mode]}
                  </p>
                  {e.mode !== 'transfer' && <Portions item={e} names={book.names} shares={shares} />}
                </div>
                <b>¥{money(e.cents)}</b>
                <div className="row">
                  <button
                    className="icon"
                    onClick={() => open({ edit: e })}
                    aria-label={'修改第 ' + e.id + ' 笔 ' + e.memo}
                  >
                    <Pencil />
                  </button>
                  <button
                    className="icon"
                    onClick={() =>
                      commit({ ...book, entries: book.entries.filter((row) => row.id !== e.id) }, '删除')
                    }
                    aria-label={'删除第 ' + e.id + ' 笔 ' + e.memo}
                  >
                    <Trash2 />
                  </button>
                </div>
              </div>
            ))}
            {!log.length && <p className="small muted">这里暂时没有记录。</p>}
          </div>
        </section>
      )}
      {dialog === 'leave' ? (
        <Modal title="切换账本" close={close}>
          <div className="stack">
            <p>当前账本只保存在这一页。切换后会清空，请先下载 JSON 文件，下次从「导入账本」继续。</p>
            <div className="actions">
              <button className="btn" onClick={download}>
                <Download />
                保存账本
              </button>
              <button className="btn" onClick={close}>
                返回
              </button>
              <button className="btn danger" onClick={leave}>
                清空并切换
              </button>
            </div>
          </div>
        </Modal>
      ) : dialog === 'members' ? (
        <Modal title="管理成员" close={close}>
          <Members initial={book} close={close} done={(data) => commit(data, '成员修改')} />
        </Modal>
      ) : (
        dialog && (
          <Modal
            title={dialog.edit ? '修改记录' : dialog.pay ? '登记已完成的转账' : '记一笔'}
            close={close}
          >
            <BillEntry
              names={book.names}
              item={dialog.edit}
              id={dialog.edit?.id ?? nextId(book)}
              pay={dialog.pay}
              done={record}
              close={close}
            />
            <Notice bad>{error}</Notice>
          </Modal>
        )
      )}
    </div>
  )
}
export default function Split({ example = false, onUnsaved }: { example?: boolean } & Guard) {
  const [opened, set] = useState<Book | null>(() => (example ? sampleBook() : null))
  return (
    <div className="stack people">
      <div className="row between">
        <LocalNote>只在本页算账。关闭前请保存账本，不会自动上传。</LocalNote>
        <span className="tag small muted">
          <Coins size={17} /> 单位为元，按分结算
        </span>
      </div>
      {opened ? (
        <Ledger initial={opened} onUnsaved={onUnsaved} leave={() => set(null)} />
      ) : (
        <NewBook open={set} />
      )}
    </div>
  )
}
