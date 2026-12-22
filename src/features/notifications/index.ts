// @env browser

import type { CleanupFn, OptionRef } from '../../core/types'
import type { DetailsCacheEntry, NotificationConfig, NotificationItem, NotificationStatus } from './types'
import { defineFeature } from '../../core/feature'
import { useOption } from '../../core/options'
import { injectStyle } from '../../core/style'
import {
  NOTIFICATIONS_CHANNEL_NAME,
  NOTIFICATIONS_NAME,
  NOTIFICATIONS_STORAGE_KEY,
  NOTIFICATIONS_STYLE_ID,
  OPTION_AUTO_MARK_DONE,
  OPTION_ENHANCE_NOTIFICATION_SHELF,
  OPTION_HIDE_CHECKBOX,
  OPTION_HIDE_EMPTY_INBOX_IMAGE,
  OPTION_HIDE_ISSUE_NUMBER,
  OPTION_SHOW_DETAILS,
  OPTION_SHOW_REACTIONS,
} from './constants'
import {
  createPopupController,
  fetchDetail,
  readDetailsCache,
  registerReactions,
} from './details'
import {
  getExternalLinkTarget,
  getReasonMarkedDone,
  isArchivePage,
  isBotAppHref,
  isInboxView,
  isNotificationPage,
  stripUrlFragmentAndQuery,
} from './rules'
import { enhanceNotificationShelf } from './shelf'
import { buildNotificationsCss } from './styles'

interface DedupeMessage {
  type: 'check-dedupe'
  time: number
  url: string
}

function readConfig(): NotificationConfig {
  try {
    const raw = globalThis.localStorage.getItem(NOTIFICATIONS_STORAGE_KEY)
    return raw
      ? JSON.parse(raw) as NotificationConfig
      : {}
  }
  catch {
    return {}
  }
}

function writeConfig(config: NotificationConfig): void {
  globalThis.localStorage.setItem(NOTIFICATIONS_STORAGE_KEY, JSON.stringify(config))
}

function detectStatus(el: Element): NotificationStatus {
  if (el.querySelector('.color-fg-open'))
    return 'open'
  if (el.querySelector('.color-fg-done'))
    return 'done'
  if (el.querySelector('.color-fg-closed'))
    return 'closed'
  if (el.querySelector('.color-fg-muted'))
    return 'muted'
  return 'unknown'
}

function colorizeNotificationType(el: HTMLElement, notificationType: string): void {
  if (notificationType === 'mention')
    el.classList.add('color-fg-open')
  else if (notificationType === 'author')
    el.style.color = 'var(--color-scale-green-5)'
  else if (notificationType === 'ci activity')
    el.classList.add('color-fg-muted')
  else if (notificationType === 'commented')
    el.style.color = 'var(--color-scale-blue-4)'
  else if (notificationType === 'subscribed')
    el.remove()
  else if (notificationType === 'state change')
    el.classList.add('color-fg-muted')
  else if (notificationType === 'review requested')
    el.classList.add('color-fg-done')
}

function externalizeLinks(): void {
  for (const anchor of document.querySelectorAll<HTMLAnchorElement>('a')) {
    const target = getExternalLinkTarget(anchor.href)
    if (target)
      anchor.target = target
  }
}

function removeBotAvatars(): void {
  for (const avatar of document.querySelectorAll<HTMLAnchorElement>('.AvatarStack-body > a')) {
    const rawHref = avatar.getAttribute('href') || avatar.href
    if (isBotAppHref(rawHref) || isBotAppHref(avatar.href))
      avatar.remove()
  }
}

function hasNewNotifications(): boolean {
  return Boolean(document.querySelector('.js-updatable-content a[href="/notifications?query="]'))
}

function refreshNotifications(): void {
  if (!isNotificationPage(new URL(globalThis.location.href)))
    return

  const button = document.querySelector<HTMLAnchorElement>('.filter-list a[href="/notifications"]')
  if (button)
    button.click()
  else
    globalThis.location.reload()
}

function autoMarkDone(items: NotificationItem[]): void {
  // eslint-disable-next-line no-console
  console.info(`[${NOTIFICATIONS_NAME}] ${items.length} notifications found`)
  // eslint-disable-next-line no-console
  console.table(items)

  let count = 0
  const done: Array<{ title: string, reason: string, url: string }> = []

  for (const item of items) {
    if (item.starred)
      continue

    const reason = getReasonMarkedDone(item)
    if (!reason)
      continue

    count++
    item.markDone()
    done.push({
      title: item.title,
      reason,
      url: item.url,
    })
  }

  if (done.length > 0) {
    // eslint-disable-next-line no-console
    console.log(`[${NOTIFICATIONS_NAME}]`, `${count} notifications marked done`)
    // eslint-disable-next-line no-console
    console.table(done)
  }

  if (count >= 5)
    setTimeout(refreshNotifications, 200)
}

interface NotificationOptions {
  autoMarkDone: OptionRef<boolean>
  hideCheckbox: OptionRef<boolean>
  hideIssueNumber: OptionRef<boolean>
  hideEmptyInboxImage: OptionRef<boolean>
  enhanceShelf: OptionRef<boolean>
  showDetails: OptionRef<boolean>
  showReactions: OptionRef<boolean>
}

function getNotificationOptions(): NotificationOptions {
  return {
    autoMarkDone: useOption(OPTION_AUTO_MARK_DONE, 'Auto mark done', true),
    hideCheckbox: useOption(OPTION_HIDE_CHECKBOX, 'Hide checkbox', true),
    hideIssueNumber: useOption(OPTION_HIDE_ISSUE_NUMBER, 'Hide issue number', true),
    hideEmptyInboxImage: useOption(OPTION_HIDE_EMPTY_INBOX_IMAGE, 'Hide empty inbox image', true),
    enhanceShelf: useOption(OPTION_ENHANCE_NOTIFICATION_SHELF, 'Enhance notification shelf', true),
    showDetails: useOption(OPTION_SHOW_DETAILS, 'Detail Preview', false),
    showReactions: useOption(OPTION_SHOW_REACTIONS, 'Reactions Preview', false),
  }
}

function enhanceNotificationRow(
  el: HTMLElement,
  options: NotificationOptions,
  detailsCache: Record<string, DetailsCacheEntry>,
  popupController: ReturnType<typeof createPopupController>,
): NotificationItem | undefined {
  const linkEl = el.querySelector<HTMLAnchorElement>('a.notification-list-item-link')
  const avatarStack = el.querySelector('.AvatarStack')
  const notificationTypeEl = avatarStack?.nextElementSibling as HTMLElement | null
  const titleEl = el.querySelector('.markdown-title')
  if (!linkEl || !notificationTypeEl || !titleEl)
    return undefined

  const itemUrl = linkEl.href
  const status = detectStatus(el)
  const notificationType = (notificationTypeEl.textContent ?? '').trim()
  const datetime = el.querySelector('relative-time')?.getAttribute('datetime')
  const timestamp = datetime
    ? new Date(datetime).getTime()
    : undefined

  const item: NotificationItem = {
    title: (titleEl.textContent ?? '').trim(),
    el,
    url: itemUrl,
    urlBare: stripUrlFragmentAndQuery(itemUrl),
    read: el.classList.contains('notification-read'),
    starred: el.classList.contains('notification-starred'),
    type: notificationType,
    status,
    isClosed: ['closed', 'done', 'muted'].includes(status),
    timestamp,
    markDone: () => {
      // eslint-disable-next-line no-console
      console.log(`[${NOTIFICATIONS_NAME}]`, 'Mark notifications done', item)
      const checkIcon = el.querySelector('button[type=submit] .octicon-check')
      const submitButton = checkIcon?.closest<HTMLButtonElement>('button[type=submit]')
      submitButton?.click()
    },
  }

  if (!el.classList.contains('enhanced-notification')) {
    colorizeNotificationType(notificationTypeEl, notificationType)

    const plusOneEl = [
      ...el.querySelectorAll('.d-md-flex'),
    ]
      .find(node => (node.textContent ?? '').trim().startsWith('+'))
    plusOneEl?.remove()

    if (options.hideIssueNumber.value) {
      const issueNo = linkEl.children[1]?.children?.[0]?.querySelector('.color-fg-muted')
      if (issueNo && (issueNo.textContent ?? '').trim().startsWith('#'))
        issueNo.remove()
    }

    if (options.showDetails.value || options.showReactions.value) {
      void fetchDetail(item, detailsCache).then((subject) => {
        if (!subject)
          return
        if (options.showReactions.value)
          registerReactions(item, subject)
        if (options.showDetails.value)
          popupController.registerPopup(item, subject)
      })
    }
  }

  el.classList.add('enhanced-notification')
  return item
}

let broadcastChannel: BroadcastChannel | undefined
let broadcastInitTime = 0

function ensureBroadcastChannel(): BroadcastChannel | undefined {
  if (typeof BroadcastChannel === 'undefined')
    return undefined

  if (!broadcastChannel) {
    broadcastInitTime = Date.now()
    broadcastChannel = new BroadcastChannel(NOTIFICATIONS_CHANNEL_NAME)
    broadcastChannel.onmessage = ({ data }: MessageEvent<DedupeMessage>) => {
      if (!isNotificationPage(new URL(globalThis.location.href)))
        return

      // eslint-disable-next-line no-console
      console.log(`[${NOTIFICATIONS_NAME}]`, 'Received message', data)
      if (data?.type === 'check-dedupe' && data.time > broadcastInitTime) {
        globalThis.close()
        globalThis.location.href = 'https://close-me.netlify.app'
      }
    }
  }

  return broadcastChannel
}

function setupNotificationsInbox(url: URL, options: NotificationOptions): CleanupFn {
  const cleanups: CleanupFn[] = []
  const detailsCache = readDetailsCache()
  const popupController = createPopupController(detailsCache)
  cleanups.push(popupController.cleanup)

  const channel = ensureBroadcastChannel()
  channel?.postMessage({
    type: 'check-dedupe',
    time: broadcastInitTime,
    url: url.href,
  } satisfies DedupeMessage)

  const onVisibilityChange = (): void => {
    if (document.visibilityState === 'visible')
      refreshNotifications()
  }
  document.addEventListener('visibilitychange', onVisibilityChange)
  cleanups.push(() => document.removeEventListener('visibilitychange', onVisibilityChange))

  const checkAllContainer = document.querySelector('.js-check-all-container')?.children[0]
  if (checkAllContainer) {
    const observer = new MutationObserver(() => {
      if (hasNewNotifications())
        refreshNotifications()
    })
    observer.observe(checkAllContainer, {
      childList: true,
      subtree: true,
    })
    cleanups.push(() => observer.disconnect())
  }

  const items: NotificationItem[] = []
  for (const el of document.querySelectorAll<HTMLElement>('.notifications-list-item')) {
    const item = enhanceNotificationRow(el, options, detailsCache, popupController)
    if (item)
      items.push(item)
  }

  externalizeLinks()
  removeBotAvatars()

  if (isInboxView(url.search) && options.autoMarkDone.value)
    autoMarkDone(items)

  return () => {
    for (const fn of cleanups)
      fn()
  }
}

export const notificationsFeature = defineFeature({
  id: 'notifications',
  name: 'Refined Notifications',
  description: 'Enhances the GitHub Notifications page with auto-mark-done rules, deduplication, previews, and a quick Done FAB.',
  optionKey: 'rgu_feature_notifications',
  match: () => true,
  registerOptions() {
    getNotificationOptions()
  },
  setup({ url }) {
    const options = getNotificationOptions()

    if (isArchivePage(url)) {
      globalThis.location.pathname = '/notifications'
      return
    }

    const cleanups: CleanupFn[] = [
      injectStyle(
        NOTIFICATIONS_STYLE_ID,
        buildNotificationsCss({
          hideCheckbox: options.hideCheckbox.value,
          enhanceNotificationShelf: options.enhanceShelf.value,
          hideEmptyInboxImage: options.hideEmptyInboxImage.value,
        }),
      ),
    ]

    if (isNotificationPage(url)) {
      cleanups.push(setupNotificationsInbox(url, options))
    }
    else if (options.enhanceShelf.value) {
      const config = readConfig()
      cleanups.push(enhanceNotificationShelf(config, () => writeConfig(config)))
    }

    return () => {
      for (const fn of cleanups)
        fn()
    }
  },
})
