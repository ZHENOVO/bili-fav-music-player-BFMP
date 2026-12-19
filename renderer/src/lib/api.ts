import { demoBackend } from './demo'
import type { ApiResult } from '@/types'

const live = typeof window !== 'undefined' ? window.bili : undefined

export const isDemo = !live || live.env.demo
export const backend: NonNullable<Window['bili']> = !live || live.env.demo ? demoBackend : live

export class ApiError extends Error {
  code: string | number
  auth: boolean

  constructor(message: string, code: string | number = 'UNKNOWN', auth = false) {
    super(message)
    this.name = 'ApiError'
    this.code = code
    this.auth = auth
  }
}

export async function unwrap<T>(promise: Promise<ApiResult<T>>): Promise<T> {
  const result = await promise
  if (!result.ok) {
    throw new ApiError(result.error.message, result.error.code, Boolean(result.error.auth))
  }
  return result.data
}

export function isAuthError(error: unknown): boolean {
  return error instanceof ApiError && error.auth
}

export function errorMessage(error: unknown, fallback = '操作失败了，请稍后再试'): string {
  if (error instanceof ApiError) return error.message
  if (error instanceof Error && error.message) return error.message
  return fallback
}
