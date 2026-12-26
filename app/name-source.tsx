'use client'
import { useRef, useState } from 'react'
import { FileUp, Download, Files, ShieldCheck, X } from 'lucide-react'
import { source, parseSource, maxChars, maxNames, type Source, type ListMode } from '@/lib/roster'
import { save, fault } from '@/lib/client'
import { rowsCsv } from '@/lib/inbox'
import { Notice } from './ui'
export function CsvButton({
  rows,
  file,
  label = '导出 CSV',
}: {
  rows: () => string[][]
  file: string
  label?: string
}) {
  return (
    <button
      type="button"
      className="btn"
      onClick={() =>
        save(new Blob([rowsCsv(rows())], { type: 'text/csv;charset=utf-8' }), file + '.csv')
      }
    >
      <Download />
      {label}
    </button>
  )
}
export function LocalNote({ children }: { children: string }) {
  return (
    <p className="people-safe">
      <ShieldCheck size={17} />
      {children}
    </p>
  )
}
export function NamesInput({
  title,
  value,
  update,
  parsed,
  placeholder,
  filenames,
  allowFiles,
  small = false,
}: {
  title: string
  value: Source
  update: (v: Source, filenames?: boolean) => void
  parsed: ReturnType<typeof parseSource>
  placeholder: string
  filenames?: boolean
  allowFiles?: boolean
  small?: boolean
}) {
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const [replace, ask] = useState<{ data: Source; files: boolean; hint: string } | null>(null)
  const input = useRef<HTMLInputElement>(null),
    fileInput = useRef<HTMLInputElement>(null)
  const commit = (next: Source, mode = !!filenames) => {
    ask(null)
    setError('')
    update(next, mode)
  }
  function prepare(data: Source, files: boolean, hint: string) {
    if (data.raw.length > maxChars || parseSource(data).values.length > maxNames)
      throw new Error('一次最多 5000 项、30 万字。')
    if (value.raw.trim()) ask({ data, files, hint })
    else commit(data, files)
  }
  async function readText(file?: File) {
    if (!file) return
    setPending(true)
    setError('')
    ask(null)
    try {
      if (file.size > 1024 * 1024) throw new Error('请选择 1 MB 内的 CSV、TSV 或 TXT。')
      if (!/\.(csv|tsv|txt)$/i.test(file.name))
        throw new Error('Excel 请直接复制单元格，或另存为 CSV 再导入。')
      const bytes = await file.arrayBuffer()
      let text: string
      try {
        text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
      } catch {
        try {
          text = new TextDecoder('gb18030', { fatal: true }).decode(bytes)
        } catch {
          throw new Error('请另存为 UTF-8 编码的文本。')
        }
      }
      const data = source(
        text,
        /\.csv$/i.test(file.name) ? 'csv' : /\.tsv$/i.test(file.name) ? 'tab' : 'auto',
      )
      if (!text.trim() || text.includes('\u0000'))
        throw new Error('文件为空或无法读取，请另存为 UTF-8 文本。')
      prepare(data, false, file.name)
    } catch (e) {
      setError(fault(e))
    } finally {
      setPending(false)
    }
  }
  function names(files: FileList | null) {
    if (!files?.length) return
    ask(null)
    setError('')
    try {
      if (files.length > maxNames) throw new Error('一次最多选 5000 个文件。')
      const list = Array.from(files, (f) => f.name)
      if (list.some((n) => /[\r\n]/.test(n))) throw new Error('文件名中有换行，请改名后再试。')
      prepare(source(list.join('\n'), 'line'), true, files.length + ' 个文件名')
    } catch (e) {
      setError(fault(e))
    }
  }
  return (
    <div className="name-source">
      <div className="row between">
        <h2>{title}</h2>
        <div className="row">
          <span className="meta muted">{pending ? '读取中…' : parsed.values.length + ' 项'}</span>
          {value.raw && (
            <button
              type="button"
              disabled={pending}
              className="text-link small"
              onClick={() => ask({ data: source(), files: false, hint: '' })}
            >
              <X size={16} />
              清空
            </button>
          )}
        </div>
      </div>
      <textarea
        rows={small ? 4 : 6}
        aria-label={title}
        value={value.raw}
        placeholder={placeholder}
        disabled={pending}
        spellCheck={false}
        autoComplete="off"
        onChange={(e) => commit({ ...value, raw: e.target.value })}
        onDragOver={(e) => {
          if (allowFiles && !pending && e.dataTransfer.types.includes('Files')) e.preventDefault()
        }}
        onDrop={(e) => {
          if (e.dataTransfer.files.length) {
            e.preventDefault()
            if (allowFiles && !pending) names(e.dataTransfer.files)
          }
        }}
      />
      <div className="row name-buttons">
        <input
          ref={input}
          type="file"
          aria-label={'导入' + title}
          hidden
          accept=".csv,.tsv,.txt"
          onChange={(e) => {
            void readText(e.target.files?.[0])
            e.target.value = ''
          }}
        />
        <button
          type="button"
          disabled={pending}
          className="text-link small"
          onClick={() => input.current?.click()}
        >
          <FileUp />
          导入表格或文本
        </button>
        {allowFiles && (
          <>
            <input
              ref={fileInput}
              type="file"
              multiple
              hidden
              aria-label="只读取文件名"
              onChange={(e) => {
                names(e.target.files)
                e.target.value = ''
              }}
            />
            <button
              type="button"
              disabled={pending}
              className="text-link small"
              onClick={() => fileInput.current?.click()}
            >
              <Files />
              提取文件名
            </button>
          </>
        )}
      </div>
      {replace && (
        <div className="people-confirm">
          <p>
            {replace.hint
              ? '用「' + replace.hint + '」替换现有的' + title + '？'
              : '确定清空' + title + '？'}
          </p>
          <div className="row">
            <button type="button" className="btn" onClick={() => ask(null)}>
              取消
            </button>
            <button
              type="button"
              className="btn primary"
              onClick={() => commit(replace.data, replace.files)}
            >
              {replace.hint ? '替换名单' : '确认清空'}
            </button>
          </div>
        </div>
      )}
      <div className="row name-settings">
        <select
          aria-label={title + '分隔方式'}
          value={value.mode}
          disabled={pending}
          onChange={(e) => commit({ ...value, mode: e.target.value as ListMode, column: 0 })}
        >
          <option value="auto">换行、逗号或表格</option>
          <option value="line">每行一项</option>
          <option value="space">也按空格分开</option>
          <option value="csv">CSV 逗号分列</option>
          <option value="tab">表格制表符分列</option>
        </select>
        {parsed.keys.length > 1 && (
          <select
            aria-label={title + '使用列'}
            value={value.column}
            disabled={pending}
            onChange={(e) => commit({ ...value, column: Number(e.target.value) })}
          >
            {value.column >= parsed.keys.length && <option value={value.column}>重新选列</option>}
            {parsed.keys.map((label, i) => (
              <option key={i} value={i}>
                第 {i + 1} 列{label ? ' · ' + label : ''}
              </option>
            ))}
          </select>
        )}
        <label className="check small">
          <input
            type="checkbox"
            checked={value.header}
            disabled={pending}
            onChange={(e) => commit({ ...value, header: e.target.checked })}
          />
          首行是表头
        </label>
      </div>
      {allowFiles && (
        <label className="check small">
          <input
            type="checkbox"
            disabled={pending}
            checked={!!filenames}
            onChange={(e) =>
              commit(
                { ...value, mode: e.target.checked ? 'line' : 'auto', header: false, column: 0 },
                e.target.checked,
              )
            }
          />
          从文件名中匹配名单
        </label>
      )}
      {filenames && (
        <p className="muted small">
          每行一个文件名。用下划线、空格或短横线隔开姓名和作业名。只读取文件名。
        </p>
      )}
      {parsed.keys.length > 1 && parsed.values.length > 0 && (
        <p className="muted small">选中列预览　{parsed.values.slice(0, 3).join('、')}</p>
      )}
      {parsed.skipped > 0 && <p className="small muted">已跳过选中列为空的 {parsed.skipped} 行。</p>}
      <Notice bad>{error || parsed.failure}</Notice>
    </div>
  )
}
