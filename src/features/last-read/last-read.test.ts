import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { resetOptions } from '../../core/options'
import { LAST_READ_ANCHOR_CLASS, LAST_READ_STORAGE_KEY } from './constants'
import { lastReadFeature, queryLatestTimelineAnchor, resetLastReadState } from './index'
import { getSessionId, getStoredAnchorsFor, matchLastReadPath, setStoredAnchorsFor } from './storage'

describe('last-read storage & matching', () => {
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
    resetLastReadState()
    resetOptions()
  })

  afterEach(() => {
    document.body.innerHTML = ''
    resetLastReadState()
    resetOptions()
  })

  it('matches issues, pulls, and discussions paths only', () => {
    expect(matchLastReadPath('/antfu/repo/issues/12')).toBe('/antfu/repo/issues/12')
    expect(matchLastReadPath('/antfu/repo/pull/34')).toBe('/antfu/repo/pull/34')
    expect(matchLastReadPath('/antfu/repo/discussions/56')).toBe('/antfu/repo/discussions/56')
    expect(matchLastReadPath('/antfu/repo/pull/34/files')).toBeUndefined()
    expect(matchLastReadPath('/notifications')).toBeUndefined()
  })

  it('uses exact legacy storage keys for history and session id', () => {
    const session = getSessionId()
    expect(sessionStorage.getItem(`${LAST_READ_STORAGE_KEY}:session-id`)).toBe(session)

    setStoredAnchorsFor('/antfu/repo/issues/1', [
      { anchor: 'IC_1', time: 1700000000000, session },
    ])
    expect(localStorage.getItem(`${LAST_READ_STORAGE_KEY}:/antfu/repo/issues/1`)).toContain('IC_1')
    expect(getStoredAnchorsFor('/antfu/repo/issues/1')).toHaveLength(1)
  })

  it('records latest timeline item and inserts divider on subsequent visits without losing state across turbo re-renders', () => {
    document.body.innerHTML = `
      <div class="js-timeline-item" data-gid="IC_1">First comment</div>
      <div class="js-timeline-item" data-gid="IC_2">Second comment</div>
    `
    expect(queryLatestTimelineAnchor()).toBe('IC_2')

    const url = new URL('https://github.com/antfu/repo/issues/9')

    // First visit: records IC_2, no previous anchor so no divider yet
    const cleanup1 = lastReadFeature.setup({ url })
    expect(document.querySelector(`.${LAST_READ_ANCHOR_CLASS}`)).toBeNull()
    expect(getStoredAnchorsFor('/antfu/repo/issues/9')[0]?.anchor).toBe('IC_2')
    cleanup1?.()

    // Simulate leaving page and coming back later with a new comment IC_3
    resetLastReadState()
    document.body.innerHTML = `
      <div class="js-timeline-item" data-gid="IC_1">First comment</div>
      <div class="js-timeline-item" data-gid="IC_2">Second comment</div>
      <div class="js-timeline-item" data-gid="IC_3">Third comment</div>
    `

    const cleanup2 = lastReadFeature.setup({
      url,
      previousUrl: new URL('https://github.com/notifications'),
    })
    const divider = document.querySelector(`.${LAST_READ_ANCHOR_CLASS}`)
    expect(divider).toBeTruthy()
    expect(divider?.textContent).toContain('Last read until here')
    expect(divider?.querySelector('relative-time')).toBeTruthy()
    expect(divider?.previousElementSibling?.getAttribute('data-gid')).toBe('IC_2')
    expect(getStoredAnchorsFor('/antfu/repo/issues/9')[0]?.anchor).toBe('IC_3')

    // Simulate turbo:load firing immediately after turbo:render on the same pathname
    cleanup2?.()
    const cleanup3 = lastReadFeature.setup({ url, previousUrl: url })
    const dividerAfterTurbo = document.querySelector(`.${LAST_READ_ANCHOR_CLASS}`)
    expect(dividerAfterTurbo?.previousElementSibling?.getAttribute('data-gid')).toBe('IC_2')
    cleanup3?.()
  })

  it('supports modern React issue timeline event ids', () => {
    setStoredAnchorsFor('/antfu/repo/issues/10', [
      { anchor: 'evt-1', time: 1700000000000, session: 's1' },
    ])
    document.body.innerHTML = `
      <div data-timeline-event-id="evt-1">Event 1</div>
      <div data-timeline-event-id="evt-2">Event 2</div>
    `
    const url = new URL('https://github.com/antfu/repo/issues/10')
    const cleanup = lastReadFeature.setup({ url })
    const divider = document.querySelector(`.${LAST_READ_ANCHOR_CLASS}`)
    expect(divider?.previousElementSibling?.getAttribute('data-timeline-event-id')).toBe('evt-1')
    cleanup?.()
  })
})
