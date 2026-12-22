// @env browser

import type { CleanupFn } from './types'

export function injectStyle(id: string, css: string): CleanupFn {
  const existing = document.querySelector(`style[data-rgu-style="${id}"]`)
  existing?.remove()

  const style = document.createElement('style')
  style.dataset.rguStyle = id
  style.textContent = css
  ;(document.head || document.documentElement).append(style)

  return () => {
    style.remove()
  }
}
