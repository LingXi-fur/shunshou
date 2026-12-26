import { engineRoot } from '@/lib/hosting'

// Canvas on some devices silently produces PNG for unsupported MIME types.
// Test a tiny image once per WebP batch, before passing it any user pixels.
export async function nativeWebP() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1
  try {
    return await new Promise<boolean>((resolve) =>
      canvas.toBlob((b) => resolve(b?.type === 'image/webp'), 'image/webp'),
    )
  } catch {
    return false
  } finally {
    canvas.width = 0
    canvas.height = 0
  }
}

export class LocalWebP {
  private worker?: Worker
  close() {
    this.worker?.terminate()
    this.worker = undefined
  }
  // Compression runs serially. One worker is shared for the batch and
  // released on completion, explicit cancellation, error or navigation.
  async encode(canvas: HTMLCanvasElement, quality: number, signal: AbortSignal) {
    const fail = 'WebP 编码未完成，请重试或选择 JPG、PNG。'
    if (signal.aborted) throw new DOMException('已取消', 'AbortError')
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error(fail)
    const { width, height } = canvas
    const rgba = ctx.getImageData(0, 0, width, height).data
    const worker = (this.worker ??= new Worker(engineRoot() + '/webp-worker.mjs', {
      type: 'module',
      name: '顺手铺 WebP',
    }))
    return new Promise<Blob>((resolve, reject) => {
      const timer = setTimeout(() => end(), 45000)
      const abort = () => end()
      const end = (out?: Blob) => {
        clearTimeout(timer)
        signal.removeEventListener('abort', abort)
        worker.onmessage = null
        worker.onmessageerror = null
        worker.onerror = null
        if (out) resolve(out)
        else {
          this.close()
          reject(signal.aborted ? new DOMException('已取消', 'AbortError') : new Error(fail))
        }
      }
      signal.addEventListener('abort', abort, { once: true })
      worker.onmessage = (e) => {
        const data = e.data
        if (!(data instanceof ArrayBuffer) || data.byteLength < 12) {
          end()
          return
        }
        const bytes = new Uint8Array(data)
        const id = (i: number) => String.fromCharCode(...bytes.subarray(i, i + 4))
        if (id(0) !== 'RIFF' || id(8) !== 'WEBP') {
          end()
          return
        }
        end(new Blob([data], { type: 'image/webp' }))
      }
      worker.onerror = (e) => {
        e.preventDefault()
        end()
      }
      worker.onmessageerror = () => end()
      try {
        worker.postMessage({ rgba, width, height, quality }, [rgba.buffer])
      } catch {
        end()
      }
    })
  }
}
