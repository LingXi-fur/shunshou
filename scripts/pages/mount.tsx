import { createRoot } from 'react-dom/client'
import App from './main'
export function mount(target: HTMLElement) {
  createRoot(target).render(<App />)
}
