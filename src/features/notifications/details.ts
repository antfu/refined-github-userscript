// @env browser

import type { CleanupFn } from '../../core/types'
import type { DetailsCacheEntry, GitHubIssueSubject, NotificationItem } from './types'
import {
  GITHUB_TOKEN_STORAGE_KEY,
  NOTIFICATIONS_DETAILS_CACHE_KEY,
  NOTIFICATIONS_NAME,
} from './constants'
import {
  getReactionBadges,
  purgeExpiredDetailsCache,
  toGitHubApiUrl,
} from './rules'

export function readDetailsCache(): Record<string, DetailsCacheEntry> {
  try {
    const raw = globalThis.localStorage.getItem(NOTIFICATIONS_DETAILS_CACHE_KEY)
    const parsed = raw
      ? JSON.parse(raw) as Record<string, DetailsCacheEntry>
      : {}
    purgeExpiredDetailsCache(parsed)
    return parsed
  }
  catch {
    return {}
  }
}

function writeDetailsCache(cache: Record<string, DetailsCacheEntry>): void {
  globalThis.localStorage.setItem(NOTIFICATIONS_DETAILS_CACHE_KEY, JSON.stringify(cache))
}

function createApiHeaders(): HeadersInit {
  const token = globalThis.localStorage.getItem(GITHUB_TOKEN_STORAGE_KEY) || ''
  const headers: Record<string, string> = {
    'Content-Type': 'application/vnd.github+json',
  }
  if (token)
    headers.Authorization = `Bearer ${token}`
  return headers
}

export async function fetchDetail(
  item: NotificationItem,
  detailsCache: Record<string, DetailsCacheEntry>,
): Promise<GitHubIssueSubject | undefined> {
  if (detailsCache[item.urlBare]?.subject)
    return detailsCache[item.urlBare].subject

  const apiUrl = toGitHubApiUrl(item.urlBare)
  if (!apiUrl)
    return undefined

  // eslint-disable-next-line no-console
  console.log(`[${NOTIFICATIONS_NAME}]`, 'Fetching issue details', item)

  try {
    const response = await fetch(apiUrl, {
      headers: createApiHeaders(),
    })
    const data = await response.json() as GitHubIssueSubject
    detailsCache[item.urlBare] = {
      url: item.urlBare,
      lastUpdated: Date.now(),
      subject: data,
    }
    writeDetailsCache(detailsCache)
    return data
  }
  catch (error) {
    console.error(`[${NOTIFICATIONS_NAME}]`, `Failed to fetch issue details of ${item.urlBare}`, error)
    return undefined
  }
}

async function renderBody(
  item: NotificationItem,
  subject: GitHubIssueSubject,
  detailsCache: Record<string, DetailsCacheEntry>,
): Promise<string | undefined> {
  if (!subject.body)
    return undefined

  if (detailsCache[item.urlBare]?.bodyHtml)
    return detailsCache[item.urlBare].bodyHtml

  const repoName = subject.repository?.full_name || item.urlBare.split('/').slice(3, 5).join('/')

  const bodyHtml = await fetch('https://api.github.com/markdown', {
    method: 'POST',
    body: JSON.stringify({
      text: subject.body,
      mode: 'gfm',
      context: repoName,
    }),
    headers: createApiHeaders(),
  }).then(r => r.text())

  if (detailsCache[item.urlBare]) {
    detailsCache[item.urlBare].bodyHtml = bodyHtml
    writeDetailsCache(detailsCache)
  }

  return bodyHtml
}

export function registerReactions(item: NotificationItem, subject: GitHubIssueSubject): void {
  const badges = getReactionBadges(subject.reactions)
  if (badges.length === 0)
    return

  const avatarStack = item.el.querySelector('.AvatarStack')
  if (!avatarStack?.parentElement)
    return

  const reactionsEl = document.createElement('div')
  reactionsEl.classList.add('Label', 'color-fg-muted')
  Object.assign(reactionsEl.style, {
    display: 'flex',
    gap: '0.4em',
    alignItems: 'center',
    marginRight: '-1.5em',
  })

  reactionsEl.append(
    ...badges.map((badge) => {
      const span = document.createElement('span')
      span.textContent = `${badge.emoji} ${badge.count}`
      return span
    }),
  )

  avatarStack.parentElement.insertBefore(reactionsEl, avatarStack.nextElementSibling)
}

export interface PopupController {
  registerPopup: (item: NotificationItem, subject: GitHubIssueSubject) => void
  cleanup: CleanupFn
}

export function createPopupController(
  detailsCache: Record<string, DetailsCacheEntry>,
): PopupController {
  let currentPopup: HTMLElement | undefined
  let currentItem: NotificationItem | undefined
  const cleanups: CleanupFn[] = []

  function removeCurrent(): void {
    if (currentPopup?.parentElement === document.body)
      currentPopup.remove()
    currentPopup = undefined
  }

  function registerPopup(item: NotificationItem, subject: GitHubIssueSubject): void {
    if (!subject.body)
      return

    const titleNode = item.el.querySelector<HTMLElement>('.markdown-title')
    if (!titleNode)
      return

    const titleEl: HTMLElement = titleNode

    let initPromise: Promise<HTMLElement> | undefined

    async function initPopup(): Promise<HTMLElement> {
      const bodyHtml = await renderBody(item, subject, detailsCache)

      const container = document.createElement('div')
      container.className = 'Popover js-hovercard-content position-absolute'

      const bodyBoxEl = document.createElement('div')
      bodyBoxEl.className = 'Popover-message Popover-message--large Box color-shadow-large Popover-message--top-right'
      bodyBoxEl.setAttribute('style', 'overflow: auto; width: 800px; max-height: 500px;')

      const contentEl = document.createElement('div')
      contentEl.className = 'comment-body markdown-body js-comment-body'
      contentEl.innerHTML = bodyHtml ?? ''
      contentEl.setAttribute('style', 'padding: 1rem 1rem; transform-origin: left top;')

      if (subject.user) {
        const userAvatar = document.createElement('a')
        userAvatar.className = 'author text-bold Link--primary'
        Object.assign(userAvatar.style, {
          display: 'flex',
          alignItems: 'center',
          gap: '0.4em',
        })
        if (subject.user.html_url)
          userAvatar.href = subject.user.html_url

        const img = document.createElement('img')
        img.alt = `@${subject.user.login ?? ''}`
        img.className = 'avatar avatar-user'
        img.height = 18
        img.width = 18
        if (subject.user.avatar_url)
          img.src = subject.user.avatar_url

        const loginSpan = document.createElement('span')
        loginSpan.textContent = subject.user.login ?? ''
        userAvatar.append(img, loginSpan)

        const time = document.createElement('relative-time')
        if (subject.created_at)
          time.setAttribute('datetime', subject.created_at)
        time.className = 'color-fg-muted'
        time.style.marginLeft = '0.4em'

        const p = document.createElement('p')
        Object.assign(p.style, {
          display: 'flex',
          alignItems: 'center',
          gap: '0.25em',
        })
        p.append(userAvatar, time)
        contentEl.prepend(p)
      }

      bodyBoxEl.append(contentEl)
      container.append(bodyBoxEl)

      container.addEventListener('mouseenter', () => {
        void popupShow()
      })
      container.addEventListener('mouseleave', () => {
        if (currentPopup === container)
          removeCurrent()
      })

      return container
    }

    async function popupShow(): Promise<void> {
      currentItem = item
      initPromise ??= initPopup()
      const popupEl = await initPromise

      removeCurrent()
      const box = titleEl.getBoundingClientRect()
      popupEl.setAttribute(
        'style',
        `display: block; outline: none; top: ${box.top + box.height + globalThis.scrollY + 5}px; left: ${box.left - 10}px; z-index: 100;`,
      )
      document.body.append(popupEl)
      currentPopup = popupEl
    }

    const onMouseEnter = (): void => {
      void popupShow()
    }
    const onMouseLeave = (): void => {
      if (currentItem === item)
        currentItem = undefined

      setTimeout(() => {
        if (!currentItem)
          removeCurrent()
      }, 500)
    }

    titleEl.addEventListener('mouseenter', onMouseEnter)
    titleEl.addEventListener('mouseleave', onMouseLeave)

    cleanups.push(() => {
      titleEl.removeEventListener('mouseenter', onMouseEnter)
      titleEl.removeEventListener('mouseleave', onMouseLeave)
    })
  }

  return {
    registerPopup,
    cleanup() {
      removeCurrent()
      currentItem = undefined
      for (const fn of cleanups)
        fn()
      cleanups.length = 0
    },
  }
}
