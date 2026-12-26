import { hydrateRoot, createRoot } from 'react-dom/client'
import type { Screen } from '@/lib/common'
import Shop, { HistoryList } from '@/app/shop'
export function mount(target: HTMLElement, page: Screen) {
  hydrateRoot(target, <Shop page={page} />)
}
export function showHistory() {
  const node = document.createElement('div')
  document.body.appendChild(node)
  const root = createRoot(node)
  function close() {
    root.unmount()
    node.remove()
  }
  root.render(<HistoryList close={close} />)
}
