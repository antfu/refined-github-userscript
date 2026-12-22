import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createFeatureManager, defineFeature } from './feature'
import { resetOptions, useOption } from './options'
import { injectStyle } from './style'

describe('core/options', () => {
  const store = new Map<string, unknown>()
  const registered = new Map<number, { label: string, listener: () => void }>()
  let nextId = 1

  beforeEach(() => {
    store.clear()
    registered.clear()
    nextId = 1
    vi.stubGlobal('GM_getValue', (key: string, def: unknown) => (store.has(key)
      ? store.get(key)
      : def))
    vi.stubGlobal('GM_setValue', (key: string, val: unknown) => store.set(key, val))
    vi.stubGlobal('GM_registerMenuCommand', (label: string, listener: () => void) => {
      const id = nextId++
      registered.set(id, { label, listener })
      return id
    })
    vi.stubGlobal('GM_unregisterMenuCommand', (id: number) => {
      registered.delete(id)
    })
  })

  afterEach(() => {
    resetOptions()
    vi.unstubAllGlobals()
  })

  it('deduplicates options by key and refreshes menu command labels on toggle', () => {
    const onChange = vi.fn()
    const optA = useOption('test_flag', 'Test Flag', true, { reload: false, onChange })
    const optB = useOption('test_flag', 'Test Flag', true, { reload: false })

    expect(optA).toBe(optB)
    expect(optA.value).toBe(true)
    expect(registered.size).toBe(1)
    expect([
      ...registered.values(),
    ][0].label).toBe('Test Flag: ✅')

    // Invoke menu command callback
    ;[
      ...registered.values(),
    ][0].listener()

    expect(optA.value).toBe(false)
    expect(store.get('test_flag')).toBe(false)
    expect(onChange).toHaveBeenCalledWith(false)
    expect(registered.size).toBe(1)
    expect([
      ...registered.values(),
    ][0].label).toBe('Test Flag: ❌')
  })

  it('falls back to defaultValue when GM APIs are absent', () => {
    vi.unstubAllGlobals()
    const opt = useOption('no_gm_flag', 'No GM', false, { reload: false })
    expect(opt.value).toBe(false)
    opt.value = true
    expect(opt.value).toBe(true)
  })
})

describe('core/style', () => {
  afterEach(() => {
    document.head.innerHTML = ''
  })

  it('injects, deduplicates, and cleans up styles by id', () => {
    const removeA = injectStyle('demo', '.a { color: red; }')
    expect(document.querySelectorAll('style[data-rgu-style="demo"]').length).toBe(1)

    const removeB = injectStyle('demo', '.b { color: blue; }')
    const nodes = document.querySelectorAll('style[data-rgu-style="demo"]')
    expect(nodes.length).toBe(1)
    expect(nodes[0].textContent).toBe('.b { color: blue; }')

    removeA()
    expect(document.querySelectorAll('style[data-rgu-style="demo"]').length).toBe(1)
    removeB()
    expect(document.querySelectorAll('style[data-rgu-style="demo"]').length).toBe(0)
  })
})

describe('core/feature', () => {
  const store = new Map<string, unknown>()
  const commands = new Map<string, () => void>()

  beforeEach(() => {
    store.clear()
    commands.clear()
    vi.stubGlobal('GM_getValue', (key: string, def: unknown) => (store.has(key)
      ? store.get(key)
      : def))
    vi.stubGlobal('GM_setValue', (key: string, val: unknown) => store.set(key, val))
    vi.stubGlobal('GM_registerMenuCommand', (label: string, listener: () => void) => {
      commands.set(label, listener)
      return label
    })
    vi.stubGlobal('GM_unregisterMenuCommand', (id: string) => {
      commands.delete(id)
    })
  })

  afterEach(() => {
    resetOptions()
    vi.unstubAllGlobals()
  })

  it('runs matching features, cleans up on SPA events, and reacts to live feature toggles', () => {
    let currentHref = 'https://github.com/antfu/repo/pull/1'
    const setupSpy = vi.fn()
    const cleanupSpy = vi.fn()

    const feature = defineFeature({
      id: 'demo',
      name: 'Demo Feature',
      description: 'Test feature',
      optionKey: 'rgu_feature_demo',
      match: url => url.pathname.includes('/pull/'),
      setup({ url }) {
        setupSpy(url.pathname)
        return () => cleanupSpy(url.pathname)
      },
    })

    const manager = createFeatureManager([feature], {
      getUrl: () => new URL(currentHref),
    })

    const stop = manager.start()
    expect(setupSpy).toHaveBeenCalledTimes(1)
    expect(setupSpy).toHaveBeenLastCalledWith('/antfu/repo/pull/1')
    expect(cleanupSpy).toHaveBeenCalledTimes(0)

    // SPA turbo:render cleans up previous instance before setting up new one
    currentHref = 'https://github.com/antfu/repo/pull/2'
    document.dispatchEvent(new Event('turbo:render'))
    expect(cleanupSpy).toHaveBeenCalledTimes(1)
    expect(setupSpy).toHaveBeenCalledTimes(2)
    expect(setupSpy).toHaveBeenLastCalledWith('/antfu/repo/pull/2')

    // Navigating to non-matching page runs cleanup and does not re-setup
    currentHref = 'https://github.com/notifications'
    document.dispatchEvent(new Event('turbo:load'))
    expect(cleanupSpy).toHaveBeenCalledTimes(2)
    expect(setupSpy).toHaveBeenCalledTimes(2)

    // Navigating back re-enables
    currentHref = 'https://github.com/antfu/repo/pull/3'
    document.dispatchEvent(new Event('pjax:end'))
    expect(setupSpy).toHaveBeenCalledTimes(3)

    // Toggling top-level feature option off immediately cleans up
    const toggleFn = commands.get('Feature: Demo Feature: ✅')
    expect(toggleFn).toBeTypeOf('function')
    toggleFn?.()
    expect(cleanupSpy).toHaveBeenCalledTimes(3)
    expect(setupSpy).toHaveBeenCalledTimes(3)

    // Toggling back on immediately mounts
    const enableFn = commands.get('Feature: Demo Feature: ❌')
    enableFn?.()
    expect(setupSpy).toHaveBeenCalledTimes(4)

    stop()
    expect(cleanupSpy).toHaveBeenCalledTimes(4)
  })
})
