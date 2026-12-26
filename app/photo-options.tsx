'use client'
import { compressionLink, type Compression, type JoinOptions, type Paper } from '@/lib/image-plan'
import { Copy } from './ui'

type Numerical = {
  label: string
  min: number
  max: number
  value: number
  set: (v: number) => void
  optional?: boolean
}
export function Numeric({ label, min, max, value, set, optional }: Numerical) {
  return (
    <label className="field">
      {label}
      <input
        type="number"
        inputMode="numeric"
        step={1}
        min={min}
        max={max}
        placeholder={optional ? '不限制' : undefined}
        value={Number.isFinite(value) && (!optional || value) ? value : ''}
        onChange={(e) => set(e.target.value === '' && optional ? 0 : e.target.valueAsNumber)}
        onFocus={(e) => e.target.select()}
      />
    </label>
  )
}
type Settings<T> = { spec: T; update: (v: Partial<T>) => void; allowed?: string[] }
function formats(allowed: string[] | undefined, choices: string[]) {
  return choices
    .filter((k) => !allowed || allowed.includes(k) || (k === 'jpg' && allowed.includes('jpeg')))
    .map((k) => (
      <option key={k} value={k}>
        {k === 'webp'
          ? 'WebP'
          : k === 'jpg' && allowed && !allowed.includes(k)
            ? 'JPEG'
            : k.toUpperCase()}
      </option>
    ))
}
export function CompressionSettings({
  spec: c,
  update,
  share,
  allowed,
}: Settings<Compression> & { share: boolean }) {
  return (
    <>
      <div className="photo-pair">
        <Numeric label="每张上限 (KB)" min={1} max={25000} value={c.kb} set={(kb) => update({ kb })} />
        <label className="field">
          保存格式
          <select
            value={c.format}
            onChange={(e) => update({ format: e.target.value as Compression['format'] })}
          >
            {formats(allowed, ['jpg', 'webp', 'png'])}
          </select>
        </label>
      </div>
      <div className="row photo-presets">
        {[100, 200, 500, 1000].map((kb) => (
          <button key={kb} className="chip" onClick={() => update({ kb })} aria-pressed={c.kb === kb}>
            {kb} KB
          </button>
        ))}
      </div>
      <label className="field">
        尺寸处理
        <select
          value={c.policy}
          onChange={(e) => update({ policy: e.target.value as Compression['policy'] })}
        >
          <option value="auto">自动缩小，保持原比例</option>
          <option value="pad">指定宽高，完整保留</option>
          <option value="crop">指定宽高，裁切画面</option>
        </select>
      </label>
      {c.policy === 'auto' ? (
        <Numeric
          label="最长边 (px)"
          min={32}
          max={4096}
          value={c.edge}
          set={(edge) => update({ edge })}
        />
      ) : (
        <div className="photo-pair">
          <Numeric
            label="宽度 (px)"
            min={1}
            max={4096}
            value={c.width}
            set={(width) => update({ width })}
          />
          <Numeric
            label="高度 (px)"
            min={1}
            max={4096}
            value={c.height}
            set={(height) => update({ height })}
          />
        </div>
      )}
      <div className="muted small">
        {c.policy === 'auto'
          ? '超出大小时会继续缩小。'
          : c.policy === 'pad'
            ? '比例不符时在两侧或上下补边。'
            : '默认居中，可在构图预览中逐张调整位置。'}
        {c.format === 'jpg'
          ? '透明区域填白。'
          : c.format === 'png'
            ? 'PNG 保留透明，照片建议用 JPG。'
            : '保留透明。部分浏览器首次使用时需加载本机编码器。'}
        {' 大小按 1 KB = 1000 字节计算。'}
      </div>
      {share && (
        <div className="row small">
          <Copy label="复制设置链接" className="text-link" value={compressionLink(location.href, c)} />
          <span className="meta muted">只含参数，不含文件</span>
        </div>
      )}
    </>
  )
}
export function JoinSettings({ spec: j, update, allowed }: Settings<JoinOptions>) {
  return (
    <>
      <div className="tabs" aria-label="拼接方向">
        <button aria-pressed={!j.horizontal} onClick={() => update({ horizontal: false })}>
          上下拼接
        </button>
        <button aria-pressed={j.horizontal} onClick={() => update({ horizontal: true })}>
          左右拼接
        </button>
      </div>
      <div className="photo-pair">
        <Numeric
          label={j.horizontal ? '统一高度 (px)' : '统一宽度 (px)'}
          min={32}
          max={4096}
          value={j.edge}
          set={(edge) => update({ edge })}
        />
        <Numeric label="图片间距 (px)" min={0} max={200} value={j.gap} set={(gap) => update({ gap })} />
        <label className="field">
          保存格式
          <select
            value={j.format}
            onChange={(e) =>
              update({
                format: e.target.value as JoinOptions['format'],
                background:
                  e.target.value === 'jpg' && j.background === 'clear' ? 'white' : j.background,
              })
            }
          >
            {formats(allowed, ['png', 'jpg'])}
          </select>
        </label>
        <label className="field">
          背景
          <select
            value={j.background}
            onChange={(e) => update({ background: e.target.value as JoinOptions['background'] })}
          >
            <option value="white">白色</option>
            <option value="dark">深蓝</option>
            {j.format === 'png' && <option value="clear">透明</option>}
          </select>
        </label>
      </div>
      <p className="muted small">
        按顺序等比拼接，超长图片会整体缩小。切换方向会清空裁剪。需要去掉重复内容时，可在图片列表中调整。
      </p>
    </>
  )
}
export function PaperSettings({ spec: p, update }: Settings<Paper>) {
  return (
    <>
      <label className="field">
        纸张大小
        <select value={p.size} onChange={(e) => update({ size: e.target.value as Paper['size'] })}>
          <option value="a4">A4 纸张</option>
          <option value="image">跟随图片比例，无留白</option>
        </select>
      </label>
      {p.size === 'a4' && (
        <div className="photo-pair">
          <label className="field">
            纸张方向
            <select
              value={p.orientation}
              onChange={(e) => update({ orientation: e.target.value as Paper['orientation'] })}
            >
              <option value="auto">逐页自动</option>
              <option value="portrait">全部纵向</option>
              <option value="landscape">全部横向</option>
            </select>
          </label>
          <Numeric
            label="页边距 (mm)"
            min={0}
            max={40}
            value={p.margin}
            set={(margin) => update({ margin })}
          />
        </div>
      )}
      <div className="photo-pair">
        <label className="field">
          画质
          <select
            value={p.quality}
            onChange={(e) => update({ quality: e.target.value as Paper['quality'] })}
          >
            <option value="screen">小文件</option>
            <option value="standard">标准</option>
            <option value="fine">高清</option>
          </select>
        </label>
        <Numeric
          label="整份上限 (KB)"
          min={0}
          max={80000}
          value={p.kb}
          optional
          set={(kb) => update({ kb })}
        />
      </div>
      <p className="muted small">
        一张图一页，白底。限制整份大小会按页分配空间并降低画质。仅生成图片版 PDF，文字不可搜索。
      </p>
    </>
  )
}
