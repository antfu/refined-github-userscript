// @env browser

import type { OptionRef, UseOptionConfig } from './types'

interface RegisteredOption {
  reload: boolean
  commandId?: string | number
  ref: OptionRef<boolean>
  listeners: Set<(value: boolean) => void>
  reregister: () => void
}

const registry = new Map<string, RegisteredOption>()

function formatMenuLabel(title: string, enabled: boolean): string {
  return `${title}: ${enabled ? '✅' : '❌'}`
}

function reloadPageSafely(): void {
  try {
    globalThis.location?.reload()
  }
  catch {
    // Non-browser or mocked environment where reload is unavailable
  }
}

export function useOption(
  key: string,
  title: string,
  defaultValue: boolean,
  config: UseOptionConfig = {},
): OptionRef<boolean> {
  const existing = registry.get(key)
  if (existing) {
    if (config.onChange)
      existing.listeners.add(config.onChange)
    return existing.ref
  }

  const hasGM = typeof GM_getValue === 'function'
  let currentValue = hasGM
    ? Boolean(GM_getValue(key, defaultValue))
    : defaultValue
  const listeners = new Set<(value: boolean) => void>()
  if (config.onChange)
    listeners.add(config.onChange)

  const reload = config.reload ?? true

  const entry: RegisteredOption = {
    reload,
    listeners,
    ref: {
      get value(): boolean {
        return currentValue
      },
      set value(next: boolean) {
        currentValue = Boolean(next)
        if (typeof GM_setValue === 'function')
          GM_setValue(key, currentValue)

        entry.reregister()
        for (const listener of entry.listeners)
          listener(currentValue)

        if (entry.reload)
          reloadPageSafely()
      },
    },
    reregister() {
      if (typeof GM_registerMenuCommand !== 'function')
        return

      if (entry.commandId !== undefined && typeof GM_unregisterMenuCommand === 'function')
        GM_unregisterMenuCommand(entry.commandId)

      const id = GM_registerMenuCommand(formatMenuLabel(title, currentValue), () => {
        entry.ref.value = !currentValue
      })
      if (id !== undefined)
        entry.commandId = id
    },
  }

  entry.reregister()
  registry.set(key, entry)
  return entry.ref
}

export function resetOptions(): void {
  for (const entry of registry.values()) {
    if (entry.commandId !== undefined && typeof GM_unregisterMenuCommand === 'function')
      GM_unregisterMenuCommand(entry.commandId)
  }
  registry.clear()
}
