import '@/app/globals.css'
import '@/app/shelf.css'
import './pages.css'
import { copy } from '@/lib/clipboard'

// The pre-rendered shelf works without starting React. A direct #tool link
// and the first navigation both start the same single client.
const root = document.getElementById('root')!
const shelf = root.querySelector('.local-shelf')!
const share = root.querySelector<HTMLButtonElement>('footer button')!
let timer = 0
const original = share.innerHTML
share.onclick = async () => {
  clearTimeout(timer)
  try {
    await copy(location.origin + location.pathname)
    share.textContent = '已复制'
  } catch {
    share.textContent = '请复制地址栏链接'
  }
  timer = window.setTimeout(() => {
    share.innerHTML = original
  }, 2100)
}
async function open() {
  if (!Array.from(shelf.querySelectorAll('a')).some((a) => a.hash === location.hash)) return
  removeEventListener('hashchange', open)
  clearTimeout(timer)
  root.setAttribute('aria-busy', 'true')
  const status = document.createElement('p')
  status.className = 'panel small'
  status.setAttribute('role', 'status')
  status.textContent = '正在打开工具…'
  const main = root.querySelector('main')!
  main.insertBefore(status, main.firstChild)
  try {
    const { mount } = await import('./mount')
    mount(root)
  } catch (err) {
    console.error('未能加载工具模块', err)
    status.textContent = '暂时无法打开工具。请检查网络后重试。'
    const retry = document.createElement('button')
    retry.className = 'text-link'
    retry.textContent = '重新加载'
    retry.onclick = () => location.reload()
    status.appendChild(retry)
    addEventListener('hashchange', open)
  } finally {
    root.removeAttribute('aria-busy')
  }
}
addEventListener('hashchange', open)
void open()
