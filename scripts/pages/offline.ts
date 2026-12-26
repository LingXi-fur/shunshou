// Keep server transport out of every static chunk, including shared components.
export class ApiError extends Error {}
export async function request(): Promise<never> {
  throw new ApiError('多人功能需要在主站打开。')
}
