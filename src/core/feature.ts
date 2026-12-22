// @env browser

import type { CleanupFn, FeatureDefinition, FeatureManager, OptionRef } from './types'
import { useOption } from './options'

export function defineFeature(definition: FeatureDefinition): FeatureDefinition {
  return definition
}

export interface FeatureManagerOptions {
  getUrl?: () => URL
}

export function createFeatureManager(
  features: readonly FeatureDefinition[],
  options: FeatureManagerOptions = {},
): FeatureManager {
  const getUrl = options.getUrl ?? (() => new URL(globalThis.location.href))
  const cleanups = new Map<string, CleanupFn>()
  const featureToggles = new Map<string, OptionRef<boolean>>()
  let previousUrl: URL | undefined
  let started = false
  let stopListeners: CleanupFn | undefined

  function runFeatureCleanup(id: string): void {
    const cleanup = cleanups.get(id)
    if (!cleanup)
      return
    cleanups.delete(id)
    cleanup()
  }

  function run(): void {
    const url = getUrl()

    for (const feature of features) {
      runFeatureCleanup(feature.id)

      const toggle = featureToggles.get(feature.id)
      if (toggle && !toggle.value)
        continue

      if (!feature.match(url))
        continue

      const cleanup = feature.setup({ url, previousUrl })
      if (typeof cleanup === 'function')
        cleanups.set(feature.id, cleanup)
    }

    previousUrl = url
  }

  for (const feature of features) {
    const toggle = useOption(feature.optionKey, `Feature: ${feature.name}`, true, {
      reload: false,
      onChange: () => {
        if (started)
          run()
      },
    })
    featureToggles.set(feature.id, toggle)
    feature.registerOptions?.()
  }

  function stop(): void {
    if (!started)
      return
    started = false
    stopListeners?.()
    stopListeners = undefined
    for (const feature of features)
      runFeatureCleanup(feature.id)
    previousUrl = undefined
  }

  function start(): CleanupFn {
    if (started)
      return stop
    started = true

    let lastHref = getUrl().href
    const onNavigate = (): void => {
      lastHref = getUrl().href
      run()
    }
    const onPossibleUrlChange = (): void => {
      const nextHref = getUrl().href
      if (nextHref !== lastHref) {
        lastHref = nextHref
        run()
      }
    }

    document.addEventListener('pjax:end', onNavigate)
    document.addEventListener('turbo:render', onNavigate)
    document.addEventListener('turbo:load', onNavigate)
    globalThis.addEventListener('popstate', onPossibleUrlChange)

    const originalPushState = globalThis.history?.pushState
    const originalReplaceState = globalThis.history?.replaceState
    if (globalThis.history && originalPushState && originalReplaceState) {
      globalThis.history.pushState = function patchedPushState(...args) {
        const result = originalPushState.apply(this, args)
        onPossibleUrlChange()
        return result
      }
      globalThis.history.replaceState = function patchedReplaceState(...args) {
        const result = originalReplaceState.apply(this, args)
        onPossibleUrlChange()
        return result
      }
    }

    stopListeners = () => {
      document.removeEventListener('pjax:end', onNavigate)
      document.removeEventListener('turbo:render', onNavigate)
      document.removeEventListener('turbo:load', onNavigate)
      globalThis.removeEventListener('popstate', onPossibleUrlChange)

      if (globalThis.history && originalPushState && originalReplaceState) {
        globalThis.history.pushState = originalPushState
        globalThis.history.replaceState = originalReplaceState
      }
    }

    run()
    return stop
  }

  return {
    run,
    start,
    stop,
  }
}
