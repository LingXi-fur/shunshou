export class ApiError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}
export async function request<T = unknown>(dto: Record<string, unknown>, file?: Blob): Promise<T> {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), file ? 120000 : 35000)
  try {
    const data = JSON.stringify(dto)
    const headers: Record<string, string> = {
      'X-Shunshou': '1',
      'Content-Type': file ? 'application/octet-stream' : 'application/json',
    }
    if (file) headers['X-Meta'] = encodeURIComponent(data)
    const response = await fetch(file ? '/api/upload' : '/api/v1', {
      method: 'POST',
      headers,
      referrerPolicy: 'no-referrer',
      cache: 'no-store',
      body: file || data,
      signal: controller.signal,
    })
    if (!response.ok) {
      const hint = (await response.json().catch(() => ({}))) as { message?: string }
      throw new ApiError(hint.message || '服务暂时不可用，请稍后再试。', response.status)
    }
    if (dto.op === 'download') return (await response.blob()) as T
    return await response.json()
  } catch (e) {
    if (e instanceof ApiError) throw e
    throw new ApiError('连接中断，请刷新确认状态后再试。', 0)
  } finally {
    clearTimeout(timeout)
  }
}
