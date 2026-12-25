import { z } from 'zod'
import {
  DAY,
  HEX,
  formats,
  inks,
  rooms,
  tools,
  type Info,
  type Kind,
  type Submission,
} from '../lib/common'

export class Problem extends Error {
  status: number
  constructor(message: string, status = 400) {
    super(message)
    this.status = status
  }
}
export function check(ok: unknown, hint = '请检查填写的内容。', status = 400): asserts ok {
  if (!ok) throw new Problem(hint, status)
}
const str = (len: number) => z.string().trim().min(1).max(len)
const nick = z.string().trim().max(24).optional()
const bool = z.boolean().optional()
const jpeg = z
  .string()
  .max(330000)
  .refine(
    (s) =>
      s.startsWith('data:image/jpeg;base64,/9j/') &&
      /^[A-Za-z0-9+/]+={0,2}$/.test(s.slice(23)) &&
      s.length > 90,
  )
export const kindSchema = z.enum(rooms)
export const noteSchema = z.object({
  tool: z.enum(['home', ...tools]),
  category: z.enum(['遇到问题', '功能建议', '使用感受', '内容举报']),
  message: str(1200),
})
const list = z.array(str(60)).max(160)
const cfgs: Record<Kind, z.ZodTypeAny> = {
  pick: z.object({
    options: z
      .array(z.object({ label: str(120), image: jpeg.optional() }))
      .min(2)
      .max(10),
    duel: bool,
    blind: bool,
  }),
  collect: z.object({
    roster: list,
    accept: z.array(z.string().refine((v) => formats.includes(v))).max(24),
    limit: z.number().int().min(1).max(12),
    due: z.number().int().optional(),
    rename: bool,
  }),
  time: z.object({
    times: z.array(z.number().int()).min(2).max(84),
    zone: str(80),
    length: z.number().int().min(5).max(1440),
    anonymous: bool,
  }),
  diff: z.discriminatedUnion('compare', [
    z.object({
      compare: z.literal('text'),
      sides: z.tuple([z.string().max(75000), z.string().max(75000)]),
    }),
    z.object({ compare: z.literal('images'), sides: z.tuple([jpeg, jpeg]) }),
  ]),
  chat: z.object({}),
  todo: z.object({}),
  clip: z.object({}),
  wall: z.object({}),
  board: z.object({}),
}
export function configFor(kind: Kind, input: unknown, now: number, expires: number): Info {
  const cfg = cfgs[kind].parse(input) as Info
  check(
    new TextEncoder().encode(JSON.stringify(cfg)).length < 850000,
    '这组内容太大，请减少图片或缩短文本。',
  )
  if (cfg.times) {
    check(
      cfg.times.every((v) => v >= now - DAY && v < now + DAY * 366 * 2),
      '请设置未来两年内的候选时间。',
    )
    check(new Set(cfg.times).size === cfg.times.length, '请去掉重复时段。')
    try {
      new Intl.DateTimeFormat('en', { timeZone: cfg.zone }).format(now)
    } catch {
      throw new Problem('时区无效。')
    }
    cfg.times.sort((a, b) => a - b)
  }
  if (cfg.roster) check(new Set(cfg.roster).size === cfg.roster.length, '名单有重复项，请加上编号区分。')
  if (cfg.due) check(cfg.due > now && cfg.due <= expires, '截止时间须早于房间过期时间。')
  if (cfg.options) {
    const labels = cfg.options.filter((a) => !a.image).map((a) => a.label)
    check(new Set(labels).size === labels.length, '纯文字选项不能重复。')
    check(!cfg.duel || cfg.options.length <= 6, '两两对决最多 6 项。')
  }
  return cfg
}
export function itemFor(kind: Kind, cfg: Info, input: unknown): Submission {
  const text = z.string().trim().min(1)
  switch (kind) {
    case 'clip':
      return z.object({ text: text.max(16000) }).parse(input)
    case 'todo':
      return { ...z.object({ text: text.max(240), name: nick }).parse(input), checked: false }
    case 'chat':
    case 'wall':
      return z.object({ text: text.max(1200), name: nick }).parse(input)
    case 'board':
      return z
        .object({
          path: z
            .array(z.number().int().min(0).max(1000))
            .min(4)
            .max(600)
            .refine((v) => v.length % 2 === 0),
          weight: z.number().int().min(1).max(32),
          color: z.string().refine((x) => inks.includes(x)),
        })
        .parse(input)
    case 'time':
      return z
        .object({
          name: cfg.anonymous ? z.undefined() : str(24),
          must: bool,
          grades: z.array(z.number().int().min(0).max(2)).length(cfg.times!.length),
        })
        .parse(input)
    case 'pick': {
      const n = cfg.options!.length
      const opt = z
        .number()
        .int()
        .min(0)
        .max(n - 1)
      if (!cfg.duel)
        return z.object({ choice: opt, text: z.string().trim().max(300).optional() }).parse(input)
      const vote = z
        .object({
          order: z.array(opt).length((n * (n - 1)) / 2),
          text: z.string().trim().max(300).optional(),
        })
        .parse(input)
      let p = 0
      for (let a = 0; a < n; a++)
        for (let b = a + 1; b < n; b++) {
          const w = vote.order[p++]
          check(w === a || w === b, '对决结果不完整。')
        }
      return vote
    }
    default:
      throw new Problem('这个工具不接受该操作。')
  }
}
export function keyOf(data: unknown) {
  return z.string().regex(HEX).parse(data)
}
export function ttlOf(value: unknown) {
  const ttl = z.number().int().parse(value)
  check(
    [600000, 3600000, 6 * 3600000, DAY, 3 * DAY, 7 * DAY, 14 * DAY, 30 * DAY].includes(ttl),
    '请选择有效时长。',
  )
  return ttl
}
export const cap = (kind: Kind) =>
  kind === 'board'
    ? 400
    : kind === 'chat'
      ? 300
      : kind === 'collect'
        ? 160
        : kind === 'clip'
          ? 24
          : kind === 'time'
            ? 150
            : kind === 'pick'
              ? 500
              : 180
