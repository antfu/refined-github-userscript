// @env browser

import type { OptionRef } from '../../core/types'
import type { LastReadRecord } from './types'
import { defineFeature } from '../../core/feature'
import { useOption } from '../../core/options'
import {
  LAST_READ_ANCHOR_CLASS,
  LAST_READ_AUTO_SCROLL_OPTION,
  LAST_READ_NAME,
} from './constants'
import {
  getSessionId,
  getStoredAnchorsFor,
  matchLastReadPath,
  setStoredAnchorsFor,
} from './storage'

export function queryLatestTimelineAnchor(): string | undefined {
  const legacyTimelines = [
    ...document.querySelectorAll('.js-timeline-item'),
  ]
  const legacyLast = legacyTimelines.at(-1)
  if (legacyLast)
    return legacyLast.getAttribute('data-gid') ?? undefined

  const newTimelines = [
    ...document.querySelectorAll('[data-timeline-event-id]'),
  ]
  const newLast = newTimelines.at(-1)
  if (newLast)
    return newLast.getAttribute('data-timeline-event-id') ?? undefined

  return undefined
}

function createDividerLine(): HTMLDivElement {
  const line = document.createElement('div')
  Object.assign(line.style, {
    height: '1px',
    width: '100%',
    backgroundColor: 'var(--display-orange-borderColor-emphasis)',
    margin: 'auto',
  })
  return line
}

function createRelativeTimeTag(time: number): HTMLElement {
  const tag = document.createElement('relative-time')
  tag.setAttribute('datetime', new Date(time).toISOString())
  return tag
}

function findTimelineElement(anchorId: string): Element | null {
  const escaped = typeof CSS !== 'undefined' && typeof CSS.escape === 'function'
    ? CSS.escape(anchorId)
    : anchorId.replaceAll('"', '\\"')
  return document.querySelector(`.js-timeline-item[data-gid="${escaped}"]`)
    ?? document.querySelector(`[data-timeline-event-id="${escaped}"]`)
}

function insertAfterAnchor(record: LastReadRecord, autoScroll: boolean): HTMLElement | undefined {
  document.querySelectorAll(`.${LAST_READ_ANCHOR_CLASS}`).forEach(el => el.remove())

  const timeline = findTimelineElement(record.anchor)
  if (!timeline) {
    console.warn(`[${LAST_READ_NAME}] Failed to find timeline item with ID ${record.anchor}`)
    return undefined
  }

  const anchor = document.createElement('div')
  anchor.className = LAST_READ_ANCHOR_CLASS
  Object.assign(anchor.style, {
    padding: '8px',
    color: 'var(--display-orange-fgColor)',
    borderRadius: '6px',
    margin: '8px 0',
    display: 'grid',
    gap: '0.25rem',
    gridTemplateColumns: '1fr auto auto 1fr',
  })

  anchor.append(
    createDividerLine(),
    document.createTextNode('Last read until here'),
    createRelativeTimeTag(record.time),
    createDividerLine(),
  )
  timeline.after(anchor)

  if (autoScroll && typeof anchor.scrollIntoView === 'function')
    anchor.scrollIntoView({ behavior: 'smooth', block: 'center' })

  return anchor
}

let lastProcessedPath: string | undefined
let lastDisplayedRecord: LastReadRecord | undefined

export function resetLastReadState(): void {
  lastProcessedPath = undefined
  lastDisplayedRecord = undefined
}

function getAutoScrollOption(): OptionRef<boolean> {
  return useOption(
    LAST_READ_AUTO_SCROLL_OPTION,
    'Auto scroll to last read position',
    true,
  )
}

export const lastReadFeature = defineFeature({
  id: 'last-read',
  name: 'Last Read Indicator',
  description: 'Shows the last read position on GitHub issues, pull requests, and discussions.',
  optionKey: 'rgu_feature_last_read',
  match: url => Boolean(matchLastReadPath(url.pathname)),
  registerOptions() {
    getAutoScrollOption()
  },
  setup({ url, previousUrl }) {
    const autoScrollOption = getAutoScrollOption()

    const pathname = matchLastReadPath(url.pathname)
    if (!pathname)
      return

    const latest = queryLatestTimelineAnchor()
    if (!latest)
      return

    const isSamePath = previousUrl?.pathname === pathname && pathname === lastProcessedPath
    const stored = getStoredAnchorsFor(pathname)
    const displayRecord = isSamePath ? lastDisplayedRecord : stored[0]

    if (!isSamePath) {
      lastProcessedPath = pathname
      lastDisplayedRecord = displayRecord

      // eslint-disable-next-line no-console
      console.log(`[${LAST_READ_NAME}] Report`, {
        url: pathname,
        last: displayRecord,
        latest,
      })

      if (latest !== displayRecord?.anchor) {
        stored.unshift({
          anchor: latest,
          time: Date.now(),
          session: getSessionId(),
        })
        setStoredAnchorsFor(pathname, stored)
      }
    }

    if (displayRecord && !document.querySelector(`.${LAST_READ_ANCHOR_CLASS}`))
      insertAfterAnchor(displayRecord, autoScrollOption.value && !isSamePath)

    return () => {
      document.querySelectorAll(`.${LAST_READ_ANCHOR_CLASS}`).forEach(el => el.remove())
    }
  },
})
