import type { Screen, Tool } from './common'
export const catalog: Record<
  Tool,
  { en: string; desc: string; tag: string; example: string; hue: string }
> = {
  compress: {
    en: 'Image Compressor',
    desc: '把照片压到指定 KB，也能固定像素。',
    example: '设置每张上限，批量压缩报名照和附件。',
    tag: '批量压图',
    hue: 'violet',
  },
  stitch: {
    en: 'Image Stitcher',
    desc: '拼接多张截图，检查重叠再裁剪。',
    example: '拖动排好顺序，裁去重复内容，拼成一张图。',
    tag: '横竖拼接',
    hue: 'teal',
  },
  pdf: {
    en: 'Images to PDF',
    desc: '一张图一页，按顺序合成一份 PDF。',
    example: '排好作业、票据和讲义，可限制整份文件的大小。',
    tag: '本机转档',
    hue: 'amber',
  },
  diff: {
    en: 'DiffSee',
    desc: '对照文字、文档或图片，标出改动。',
    example: '粘贴文字，或从本机打开两个文件。',
    tag: '本机对比',
    hue: 'blue',
  },
  pick: {
    en: 'PickOne',
    desc: '发起盲选，让朋友帮你拿主意。',
    example: '发起匿名投票，文字和图片都可以。',
    tag: '多人投票',
    hue: 'coral',
  },
  mask: {
    en: 'Mask',
    desc: '识别敏感信息，手动补框后遮盖。',
    example: '在本机识别和遮盖，导出前请逐张检查。',
    tag: '本机处理',
    hue: 'mint',
  },
  time: {
    en: 'TimeTogether',
    desc: '标记空闲，找出大家都能来的时间。',
    example: '选几个时间，让大家标记能不能来。',
    tag: '多人约时间',
    hue: 'violet',
  },
  collect: {
    en: 'Collect',
    desc: '按名单收文件，核对后打包下载。',
    example: '先设好提交规则，再把参与链接发出去。',
    tag: '在线收集',
    hue: 'amber',
  },
  desk: {
    en: 'Quick Room',
    desc: '临时共享文字、留言、白板和待办。',
    example: '按需开一间，分享给同伴，到期停止访问。',
    tag: '临时协作',
    hue: 'teal',
  },
}
export const hosted = 'https://shunshou.quietflame35.chatgpt.site'
export const github = 'https://github.com/LingXi-fur/shunshou'
export const routes: Screen[] = [
  'compress',
  'stitch',
  'pdf',
  'diff',
  'pick',
  'mask',
  'time',
  'collect',
  'desk',
  'try',
  'share',
  'privacy',
  'feedback',
  'inbox',
]
