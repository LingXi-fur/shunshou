'use client'
import { useState } from 'react'
import { Check } from 'lucide-react'
import {
  allocate,
  expenseModes,
  modeLabel,
  money,
  parseCents,
  type Entry,
  type Expense,
  type Payment,
} from '@/lib/bills'
import { Notice } from './ui'
type Props = {
  names: string[]
  id: number
  item?: Entry
  pay?: Payment
  done: (item: Entry) => void
  close: () => void
}
export default function BillEntry({ names, id, item, pay, done, close }: Props) {
  const [mode, choose] = useState<Entry['mode']>(item?.mode || (pay ? 'transfer' : 'equal'))
  const [amount, setAmount] = useState(item ? money(item.cents) : pay ? money(pay.cents) : '')
  const [payer, paid] = useState(item?.payer ?? pay?.from ?? 0)
  const [recipient, receive] = useState(item?.mode === 'transfer' ? item.recipient : (pay?.to ?? 1))
  const [memo, label] = useState(item?.memo || '')
  const initial = item && item.mode !== 'transfer' ? item.parts : names.map(() => 1)
  const [included, include] = useState(initial.map(Boolean))
  const [weights, weight] = useState(
    item?.mode === 'shares' ? item.parts.map(money) : initial.map((n) => (n ? '1' : '0')),
  )
  const [fixed, assign] = useState(item?.mode === 'fixed' ? item.parts.map(money) : names.map(() => ''))
  const cents = parseCents(amount)
  const inputs = mode === 'shares' ? weights : fixed
  const numbers = inputs.map((v) => (v.trim() ? parseCents(v, true) : 0))
  const valid = numbers.every((n) => n !== null && (mode !== 'shares' || n <= 100000))
  const parts = mode === 'equal' ? included.map(Number) : numbers.map((v) => v ?? 0)
  const sum = parts.reduce((a, b) => a + b, 0)
  const delta = (cents || 0) - sum
  const remaining = inputs.filter((v) => !v.trim()).length
  const isTransfer = mode === 'transfer'
  const invalid = !cents
    ? '请填写大于 0 的金额，最多两位小数。'
    : isTransfer
      ? payer === recipient
        ? '转出人和收款人不能相同。'
        : ''
      : mode !== 'equal' && !valid
        ? mode === 'shares'
          ? '份数可填 0 到 1000，最多两位小数。'
          : '请为每个人填非负金额，最多两位小数。'
        : mode === 'fixed' && delta !== 0
          ? (delta > 0 ? '还差 ' : '超出 ') + '¥' + money(Math.abs(delta))
          : !sum
            ? '至少要有一人参与分摊。'
            : ''
  const base = {
    id,
    cents: cents || 0,
    memo: memo.trim() || (isTransfer ? '结算转账' : '日常支出'),
    payer,
  }
  const entry: Entry = mode === 'transfer' ? { ...base, mode, recipient } : { ...base, mode, parts }
  const preview = entry.mode !== 'transfer' && !invalid ? allocate(entry) : []
  function fill() {
    if (!remaining || delta <= 0) return
    const missing: Expense = {
      ...base,
      mode: 'equal',
      cents: delta,
      parts: fixed.map((v) => (v.trim() ? 0 : 1)),
    }
    const rest = allocate(missing)
    assign(fixed.map((v, i) => (v.trim() ? v : money(rest[i]))))
  }
  function toggle(i: number) {
    include(included.map((v, j) => (j === i ? !v : v)))
  }
  function division(next: Expense['mode']) {
    // Keep exclusions when switching methods. Unfilled amounts are still eligible.
    const active =
      mode === 'equal' ? included : inputs.map((v) => !v.trim() || parseCents(v, true) !== 0)
    if (next === 'equal') include(active)
    if (next === 'shares') weight(weights.map((v, i) => (active[i] ? (parseCents(v) ? v : '1') : '0')))
    if (next === 'fixed')
      assign(fixed.map((v, i) => (active[i] ? (parseCents(v, true) === 0 ? '' : v) : '0')))
    choose(next)
  }
  const control = (value: number, change: (n: number) => void) => (
    <select value={value} onChange={(e) => change(Number(e.target.value))}>
      {names.map((name, i) => (
        <option value={i} key={i}>
          {name}
        </option>
      ))}
    </select>
  )
  return (
    <form
      className="stack bill-entry-form"
      autoComplete="off"
      onSubmit={(e) => {
        e.preventDefault()
        if (!invalid) done(entry)
      }}
    >
      {!pay && !item && (
        <div className="tabs">
          <button type="button" aria-pressed={!isTransfer} onClick={() => choose('equal')}>
            记支出
          </button>
          <button type="button" aria-pressed={isTransfer} onClick={() => choose('transfer')}>
            记已转账
          </button>
        </div>
      )}
      {isTransfer && (
        <Notice>只登记已经发生的转账，更新待结算金额。顺手铺不会扣款或发送付款请求。</Notice>
      )}
      <div className="bill-amount">
        <label className="field">
          {isTransfer ? '已转金额（元）' : '支出金额（元）'}
          <input
            inputMode="decimal"
            placeholder="0.00"
            value={amount}
            maxLength={18}
            onChange={(e) => setAmount(e.target.value)}
          />
        </label>
        <label className="field">
          备注（选填）
          <input
            placeholder={isTransfer ? '例如，先转一半' : '例如，午餐或车费'}
            value={memo}
            maxLength={48}
            onChange={(e) => label(e.target.value)}
          />
        </label>
      </div>
      <div className="split-two">
        <label className="field">
          {isTransfer ? '谁转出' : '谁垫付'}
          {control(payer, paid)}
        </label>
        {isTransfer ? (
          <label className="field">谁收款{control(recipient, receive)}</label>
        ) : (
          <label className="field">
            分摊方式
            <select value={mode} onChange={(e) => division(e.target.value as Expense['mode'])}>
              {expenseModes.map((v) => (
                <option value={v} key={v}>
                  {modeLabel[v]}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      {!isTransfer && (
        <div className="stack share-inputs">
          {mode === 'equal' ? (
            <>
              <div className="row between">
                <b>参与分摊 · {sum} 人</b>
                <div className="row">
                  <button
                    type="button"
                    className="text-link small"
                    onClick={() => include(names.map(() => true))}
                  >
                    全选
                  </button>
                  <button
                    type="button"
                    className="text-link small"
                    onClick={() => include(names.map(() => false))}
                  >
                    全不选
                  </button>
                </div>
              </div>
              <div className="bill-members">
                {names.map((name, i) => (
                  <button
                    type="button"
                    key={i}
                    aria-pressed={included[i]}
                    onClick={() => toggle(i)}
                    aria-label={name + '参与分摊'}
                  >
                    <span>
                      {included[i] && <Check size={15} />}
                      {name}
                    </span>
                    <small>
                      {!included[i] ? '不参与' : preview.length ? '¥' + money(preview[i]) : '参与'}
                    </small>
                  </button>
                ))}
              </div>
            </>
          ) : (
            <>
              <div className="row between">
                <b>{mode === 'fixed' ? '已分配 ¥' + money(sum) : '分摊份数'}</b>
                {mode === 'fixed' ? (
                  <button
                    type="button"
                    className="text-link small"
                    onClick={fill}
                    disabled={!valid || !remaining || delta <= 0}
                  >
                    剩余金额平分给未填成员
                  </button>
                ) : null}
              </div>
              <p className="muted small">
                {mode === 'fixed'
                  ? '每人填实际金额。填 0 表示不参与，留空可以自动平分剩余。'
                  : '填 0 或留空表示不参与。半份可以填 0.5，两份填 2。'}
              </p>
              <div className="bill-custom">
                {names.map((name, i) => (
                  <label key={i}>
                    <span>{name}</span>
                    <input
                      inputMode="decimal"
                      value={inputs[i]}
                      aria-label={name + (mode === 'shares' ? '的份数' : '的金额')}
                      placeholder={mode === 'shares' ? '0' : '0.00'}
                      maxLength={18}
                      onChange={(e) =>
                        (mode === 'shares' ? weight : assign)(
                          inputs.map((v, j) => (i === j ? e.target.value : v)),
                        )
                      }
                    />
                    {mode === 'shares' && (
                      <small>{preview.length ? '¥' + money(preview[i]) : '份'}</small>
                    )}
                  </label>
                ))}
              </div>
            </>
          )}
          {mode !== 'fixed' && (
            <p className="muted small">按分计算。分不尽时按小数余数补齐，同余数按记录编号轮换。</p>
          )}
        </div>
      )}
      {(amount || isTransfer) && invalid && <Notice bad>{invalid}</Notice>}
      <div className="actions bill-confirm">
        <button className="btn" type="button" onClick={close}>
          取消
        </button>
        <button className="btn primary" type="submit" disabled={!!invalid}>
          {item ? '保存修改' : isTransfer ? '确认已转账' : '记下这笔'}
        </button>
      </div>
    </form>
  )
}
