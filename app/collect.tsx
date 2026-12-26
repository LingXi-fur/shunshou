'use client'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { Download, UploadCloud, FileArchive, Trash2, CheckCircle2, FolderOpen } from 'lucide-react'
import { DAY, MB, ext, formats, readSize, safeName, type Item } from '@/lib/common'
import { dateTime, fault, save, zip } from '@/lib/client'
import { Create, Expiry, TaskTitle, Copy, Confirm, Spinner, Notice, Modal } from './ui'
import { printBytes } from '@/lib/image-plan'
import type { RoomProps } from './room'
const PrepareFile = lazy(() => import('./pictures').then((m) => ({ default: m.PrepareFile })))
const imageFormats = ['jpg', 'jpeg', 'png', 'webp']
const groups = [
  ['常用文档', ['pdf', 'docx', 'xlsx', 'pptx', 'txt', 'csv', 'md', 'odt', 'ods']],
  ['图片', ['jpg', 'jpeg', 'png', 'webp', 'heic']],
  ['音视频', ['mp3', 'mp4', 'mov', 'wav']],
  ['压缩包', ['zip']],
] as const
export default function Collect() {
  const [quick] = useState(
    () => typeof location !== 'undefined' && new URLSearchParams(location.search).get('quick') === '1',
  )
  const [title, t] = useState(''),
    [ttl, setTTL] = useState(quick ? 3600000 : 7 * DAY),
    [due, setDue] = useState('')
  const [now, clock] = useState(Date.now)
  useEffect(() => {
    if (!due) return
    const id = window.setInterval(() => clock(Date.now()), 10000)
    return () => window.clearInterval(id)
  }, [due])
  const [roster, write] = useState(''),
    [limit, setLimit] = useState(10),
    [rename, setRename] = useState(true)
  const [accept, select] = useState<string[]>([]),
    [bad, error] = useState('')
  const list = roster
    .split(/[\n,，;；]+/)
    .map((v) => v.trim())
    .filter(Boolean)
  const unique = Array.from(new Set(list))
  const deadline = due ? +new Date(due) : undefined
  const issue =
    deadline && (deadline <= now || deadline > now + ttl)
      ? '截止时间必须晚于现在并早于链接过期。'
      : unique.length > 160
        ? '每个收集箱最多 160 项。'
        : list.length !== unique.length
          ? '名单里有重复项，请加编号区分。'
          : list.some((s) => s.length > 60)
            ? '每项最多 60 个字符。'
            : ''
  return (
    <div className="panel stack medium">
      <TaskTitle value={title} change={t} label="收集任务" placeholder="例如，课程作业 · 第四周" />
      <div className="row between">
        <b>提交名单（选填）</b>
        <label className="text-link small upload">
          <FolderOpen />
          导入 TXT 或 CSV
          <input
            type="file"
            accept=".txt,.csv"
            onChange={async (e) => {
              const f = e.target.files?.[0]
              if (!f) return
              e.target.value = ''
              if (f.size > 50000) {
                error('名单请控制在 50 KB 以内。')
                return
              }
              try {
                write((await f.text()).replace(/^\uFEFF/, ''))
                error('')
              } catch {
                error('文件读取失败。')
              }
            }}
          />
        </label>
      </div>
      <textarea
        rows={4}
        onChange={(e) => write(e.target.value)}
        value={roster}
        aria-label="提交名单"
        placeholder={
          '一行一个姓名或编号，也可粘贴表格中的一列。留空则不限名单。\n例如 2026-01 小林\n2026-02 小夏'
        }
      />
      <div className="row between muted small">
        <span>已识别 {unique.length} 项。参与者需准确填写，名单仅管理端可见。</span>
      </div>
      <div className="two">
        <label className="field">
          提交截止（选填，设备本地时间）
          <input
            type="datetime-local"
            value={due}
            onChange={(e) => {
              clock(Date.now())
              setDue(e.target.value)
            }}
          />
        </label>
        <Expiry value={ttl} change={setTTL} short={quick} />
      </div>
      <div className="two align-end">
        <label className="field">
          单份文件大小上限
          <select value={limit} onChange={(e) => setLimit(+e.target.value)}>
            {[1, 2, 5, 10, 12].map((n) => (
              <option key={n} value={n}>
                {n} MB
              </option>
            ))}
          </select>
        </label>
        <label className="check">
          <input type="checkbox" checked={rename} onChange={(e) => setRename(e.target.checked)} />
          自动命名为「提交人_原文件名」
        </label>
      </div>
      <details className="details">
        <summary>
          允许的文件后缀 · {accept.length ? '已选 ' + accept.length + ' 种' : '全部支持的格式'}
        </summary>
        <div className="stack tight">
          {groups.map(([label, g]) => (
            <div key={label} className="row">
              <span className="small muted">{label}</span>
              {g.map((x) => (
                <button
                  key={x}
                  className="chip"
                  aria-pressed={accept.includes(x)}
                  onClick={() =>
                    select((old) => (old.includes(x) ? old.filter((a) => a !== x) : [...old, x]))
                  }
                >
                  {x}
                </button>
              ))}
            </div>
          ))}
        </div>
      </details>
      <Notice>
        每个收集箱共 80 MB，最多 160
        份。链接到期后不可下载，建议给截止后的整理留出时间。名单只用于核对，无法证明身份，请勿收集敏感资料。
      </Notice>
      <Notice bad>{issue || bad}</Notice>
      <Create
        label="创建收集箱"
        disabled={!!issue || !!bad}
        job={{
          kind: 'collect',
          ttl,
          title,
          data: { roster: unique, accept, limit, due: deadline, rename },
        }}
      />
    </div>
  )
}
export function DropRoom({ room, saving, add, edit, download }: RoomProps) {
  const cfg = room.config,
    roster = cfg.roster || [],
    allowed = cfg.accept?.length ? cfg.accept : formats
  const [name, n] = useState(''),
    [f, set] = useState<File | null>(null),
    [bad, err] = useState(''),
    [busy, load] = useState('')
  const [trash, remove] = useState<Item | null>(null),
    [done, setDone] = useState(false),
    [now, clock] = useState(Date.now)
  const input = useRef<HTMLInputElement>(null)
  const [editImage, openEditor] = useState(false)
  const [source, keep] = useState<File>()
  const allowsPicture = allowed.some((t) => imageFormats.includes(t))
  const canPrepare = allowsPicture || allowed.includes('pdf')
  useEffect(() => {
    const handle = setInterval(() => clock(Date.now()), 10000)
    return () => clearInterval(handle)
  }, [])
  const due = cfg.due && cfg.due <= now
  const editable = !room.closed && !due
  const size = room.items.reduce((a, b) => a + (b.data.size || 0), 0)
  const missing = roster.filter((x) => !room.items.some((y) => y.data.name === x))
  const remind =
    room.title +
    ' 还差这些提交：' +
    missing.join('、') +
    '。请' +
    (cfg.due ? '在 ' + dateTime(cfg.due) + ' 前' : '尽快') +
    '交到原来的收集链接，谢谢！'
  function choose(file?: File) {
    err('')
    setDone(false)
    set(null)
    keep(file && imageFormats.includes(ext(safeName(file.name))) ? file : undefined)
    if (!file) return
    if (!allowed.includes(ext(safeName(file.name)))) {
      err('这个后缀不符合本次收集要求。')
      return
    }
    if (file.size === 0 || file.size > cfg.limit! * MB) {
      err('请选择非空且不超过 ' + cfg.limit + ' MB 的文件。')
      return
    }
    set(file)
  }
  async function submit() {
    if (!f || !name.trim()) return
    setDone(false)
    if (await add({ name: name.trim(), file: f.name }, f)) {
      setDone(true)
      keep(undefined)
      set(null)
      n('')
      if (input.current) input.current.value = ''
    }
  }
  async function getFiles(list: Item[], asZip: boolean) {
    load('正在读取文件')
    err('')
    try {
      const buf: { name: string; blob: Blob }[] = []
      for (const element of list) {
        load('下载 ' + (buf.length + 1) + ' / ' + list.length)
        const blob = await download(element.id)
        if (blob.size !== element.data.size) throw new Error('文件大小不匹配，请重新下载。')
        buf.push({ name: safeName(element.data.file!), blob })
      }
      if (asZip) {
        load('正在打包')
        await zip(buf, safeName(room.title) || '收集箱')
      } else save(buf[0].blob, buf[0].name)
    } catch (e) {
      err(fault(e))
    } finally {
      load('')
    }
  }
  return (
    <div className="stack">
      <div className="row between muted small">
        <span>
          单份 ≤ {cfg.limit} MB ·{' '}
          {cfg.accept?.length ? allowed.join(' / ') : '常用文档、图片、音视频或 ZIP'}
        </span>
        <span>{cfg.due ? '提交截止 ' + dateTime(cfg.due) : '到期前可提交'}</span>
      </div>
      {room.admin ? (
        <section className="panel stack">
          <div className="row between">
            <h2>
              已收 {room.items.length}
              {roster.length ? ' / ' + roster.length : ''} 份
            </h2>
            <button
              className="btn primary"
              disabled={!room.items.length || !!busy}
              onClick={() => getFiles(room.items, true)}
            >
              <FileArchive />
              打包下载 ZIP
            </button>
          </div>
          <div>
            <div className="meter">
              <div style={{ width: (size * 100) / (80 * MB) + '%' }} />
            </div>
            <div className="muted small">已用 {readSize(size)} / 80 MB</div>
          </div>
          {!!roster.length && (
            <div className="stack tight">
              <div className="row between">
                <b>{missing.length ? '还缺 ' + missing.length + ' 份' : '名单已收齐'}</b>
                {!!missing.length && <Copy value={remind} label="复制催交文字" />}
              </div>
              {!!missing.length && <p className="muted">{missing.join('、')}</p>}
            </div>
          )}
          {due && <Notice>已到截止时间。请在房间到期前下载。</Notice>}
        </section>
      ) : editable ? (
        <section className="panel stack medium full">
          <h2>提交文件</h2>
          <label className="field">
            姓名或编号
            <input
              maxLength={60}
              placeholder="按发起人给出的格式填写"
              value={name}
              onChange={(e) => n(e.target.value)}
            />
          </label>
          <label
            className="upload dropzone"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault()
              choose(e.dataTransfer.files[0])
            }}
          >
            <UploadCloud />
            <b>{f ? f.name : '点击选择或拖入一份文件'}</b>
            <span>{f ? printBytes(f.size) : '支持 ' + allowed.join('、')}</span>
            <input
              type="file"
              ref={input}
              accept={allowed.map((a) => '.' + a).join(',')}
              disabled={saving}
              onChange={(e) => {
                choose(e.target.files?.[0])
                e.target.value = ''
              }}
            />
          </label>
          {canPrepare && (
            <div className="row between small">
              <button className="text-link" disabled={saving} onClick={() => openEditor(true)}>
                {allowsPicture ? (source ? '处理这张图片' : '先处理图片') : '图片转 PDF'}{' '}
                <span aria-hidden="true">→</span>
              </button>
              <span className="meta muted">
                {allowsPicture ? '按收集要求在本机调整' : '把多张图合成一份再交'}
              </span>
            </div>
          )}
          {editImage && (
            <Modal title="提交前处理图片" wide close={() => openEditor(false)}>
              <Suspense fallback={<Spinner />}>
                <PrepareFile
                  receiver={{
                    allowed,
                    limit: cfg.limit! * MB,
                    initial: source,
                    use: (file) => {
                      choose(file)
                      openEditor(false)
                    },
                  }}
                />
              </Suspense>
            </Modal>
          )}
          <Notice bad>{bad}</Notice>
          <p className="muted small">
            只有发起人和提交时的浏览器可下载这份文件。重交请先撤回，同一姓名或编号只能交一份。
          </p>
          <button className="btn primary" disabled={saving || !f || !name.trim()} onClick={submit}>
            {saving ? '正在提交…' : '确认提交'}
          </button>
          {done && (
            <div className="tag success">
              <CheckCircle2 size={18} />
              提交成功，回执已生成
            </div>
          )}
        </section>
      ) : (
        <Notice>收集已停止。你仍可查看这台设备的回执。</Notice>
      )}
      {(room.admin || !editable) && <Notice bad>{bad}</Notice>}
      {busy && <Spinner>{busy}</Spinner>}
      <section className="panel stack">
        <h2>{room.admin ? '收到的文件' : '我的提交回执'}</h2>
        {!room.items.length && (
          <div className="empty">
            <FolderOpen />
            {room.admin ? '暂未收到文件，请先邀请参与。' : '这台设备还没有提交记录。'}
          </div>
        )}
        {room.items.map((it) => (
          <div key={it.id} className="item-row">
            <div className="grow">
              <b>{it.data.file}</b>
              <div className="muted small">
                {it.data.name} · {printBytes(it.data.size!)} · {dateTime(it.posted)}
              </div>
            </div>
            <button className="btn" disabled={!!busy} onClick={() => getFiles([it], false)}>
              <Download />
              下载
            </button>
            {(room.admin || editable) && (
              <button
                className="icon"
                aria-label={room.admin ? '删除文件' : '撤回文件'}
                onClick={() => remove(it)}
              >
                <Trash2 />
              </button>
            )}
          </div>
        ))}
        {room.admin && <p className="small muted">文件未经过病毒扫描，请核对来源后再打开。</p>}
      </section>
      {trash && (
        <Confirm
          label={room.admin ? '删除文件' : '撤回提交'}
          close={() => remove(null)}
          detail={'将移除 ' + trash.data.file + '，操作无法撤销。'}
          action={async () => {
            if (await edit('remove', trash.id)) setDone(false)
          }}
        />
      )}
    </div>
  )
}
