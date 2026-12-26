import '@/app/globals.css'
import '@/app/shelf.css'
import type { Screen } from '@/lib/common'
const target = document.getElementById('shop')!
const page = target.dataset.screen as Screen

function retry() {
  const message = document.createElement('div')
  message.className = 'panel empty'
  message.setAttribute('role', 'alert')
  message.textContent = '暂时无法加载工具，请检查网络。'
  const button = document.createElement('button')
  button.className = 'btn'
  button.textContent = '重新加载'
  button.onclick = () => location.reload()
  message.appendChild(button)
  const host = target.querySelector('main')!
  if (page === 'home') host.insertBefore(message, host.firstChild)
  else host.replaceChildren(message)
}
if (page === 'home') {
  const shelf = target.querySelector('.shelf')!
  const input = target.querySelector<HTMLInputElement>('.shelf-filters input')!
  const filters = target.querySelectorAll<HTMLButtonElement>('.tool-categories button')
  const cards = Array.from(shelf.querySelectorAll('a'), (a) => ({
    a,
    group: Number(a.dataset.filter),
    text: (a.textContent + ' ' + a.dataset.terms).normalize('NFKC').toLowerCase(),
  }))
  const empty = document.createElement('div')
  empty.className = 'panel empty'
  empty.hidden = true
  const restore = document.createElement('button')
  restore.className = 'text-link'
  restore.textContent = '查看全部工具'
  empty.textContent = '没有找到对应的工具'
  empty.appendChild(restore)
  shelf.parentNode!.insertBefore(empty, shelf)
  function show(category = 0, query = '') {
    const q = query.trim().normalize('NFKC').toLowerCase()
    filters.forEach((button, i) => button.setAttribute('aria-pressed', String(i === category)))
    const matches = cards.filter((row) => (!category || row.group === category) && row.text.includes(q))
    shelf.replaceChildren(...matches.map((row) => row.a))
    empty.hidden = matches.length > 0
  }
  input.disabled = false
  input.oninput = () => show(0, input.value)
  filters.forEach((button, i) => {
    button.disabled = false
    button.onclick = () => {
      input.value = ''
      show(i)
    }
  })
  restore.onclick = () => {
    filters[0].click()
    input.focus()
  }
  if (input.value) show(0, input.value)
  const recent = target.querySelector<HTMLButtonElement>('nav button')!
  recent.onclick = async () => {
    recent.disabled = true
    try {
      ;(await import('./mount')).showHistory()
    } catch {
      retry()
    } finally {
      recent.disabled = false
    }
  }
} else {
  import('./mount').then(({ mount }) => mount(target, page)).catch(retry)
}
