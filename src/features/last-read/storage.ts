import type { LastReadRecord } from './types'
import { LAST_READ_PATH_PATTERN, LAST_READ_STORAGE_KEY } from './constants'

export function matchLastReadPath(pathname: string): string | undefined {
  return LAST_READ_PATH_PATTERN.test(pathname)
    ? pathname
    : undefined
}

export function getStoredAnchorsFor(pathname: string): LastReadRecord[] {
  const key = `${LAST_READ_STORAGE_KEY}:${pathname}`
  try {
    const stored = globalThis.localStorage.getItem(key)
    if (!stored)
      return []
    const parsed = JSON.parse(stored) as unknown
    return Array.isArray(parsed)
      ? parsed as LastReadRecord[]
      : []
  }
  catch {
    return []
  }
}

export function setStoredAnchorsFor(pathname: string, records: LastReadRecord[]): void {
  const key = `${LAST_READ_STORAGE_KEY}:${pathname}`
  globalThis.localStorage.setItem(key, JSON.stringify(records))
}

export function getSessionId(): string {
  const key = `${LAST_READ_STORAGE_KEY}:session-id`
  let sessionId = globalThis.sessionStorage.getItem(key)
  if (!sessionId) {
    sessionId = new Date().toISOString()
    globalThis.sessionStorage.setItem(key, sessionId)
  }
  return sessionId
}
