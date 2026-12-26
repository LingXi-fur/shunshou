export async function copy(value: string) {
  if (!value) throw new Error('内容为空。')
  try {
    await navigator.clipboard.writeText(value)
    return
  } catch {}
  const node = document.createElement('textarea')
  node.value = value
  node.style.position = 'fixed'
  node.style.opacity = '0'
  document.body.appendChild(node)
  node.select()
  try {
    if (!document.execCommand('copy')) throw new Error('请长按或选中内容后复制。')
  } finally {
    node.remove()
  }
}
