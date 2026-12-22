import type { DetailsCacheEntry, NotificationItem } from './types'
import {
  DETAILS_CACHE_TIMEOUT,
  REACTIONS_MAP,
  STALE_NOTIFICATION_TIMEOUT,
} from './constants'

export function isNotificationPage(url: URL): boolean {
  return url.origin === 'https://github.com'
    && (url.pathname === '/notifications' || url.pathname.startsWith('/notifications/'))
}

export function isArchivePage(url: URL): boolean {
  return url.pathname === '/notifications/beta/archive'
}

export function isInboxView(search: string): boolean {
  const query = new URLSearchParams(search).get('query')
  if (!query)
    return true

  const conditions = query.split(' ')
  return ['is:done', 'is:saved'].every(condition => !conditions.includes(condition))
}

export function stripUrlFragmentAndQuery(url: string): string {
  return url.replace(/[#?].*$/, '')
}

export function getExternalLinkTarget(href: string): string | undefined {
  if (!href || href.startsWith('https://github.com/notifications'))
    return undefined

  return href.replace('https://github.com', '').replace(/[\\/?#-]/g, '_')
}

export function isBotAppHref(href: string): boolean {
  return href.startsWith('/apps/') || href.startsWith('https://github.com/apps/')
}

export function toGitHubApiUrl(urlBare: string): string | undefined {
  const apiUrl = urlBare
    .replace('https://github.com', 'https://api.github.com/repos')
    .replace('/pull/', '/pulls/')

  if (!apiUrl.includes('/issues/') && !apiUrl.includes('/pulls/'))
    return undefined

  return apiUrl
}

export function getReasonMarkedDone(
  item: Pick<NotificationItem, 'title' | 'url' | 'read' | 'type' | 'isClosed' | 'timestamp'>,
  now = Date.now(),
): string | undefined {
  if (item.isClosed && (item.read || item.type === 'subscribed'))
    return 'Closed / merged'

  if (/(?:chore|build)\((?:deps|deps-dev)\): (?:update|bump)/.test(item.title))
    return 'Renovate bot | Dependabot'

  if (/\/pull\/\d+\/files\//.test(item.url))
    return 'New commit pushed to PR'

  if (item.type === 'ci activity' && /workflow run cancell?ed/.test(item.title))
    return 'GH PR Audit Action workflow run cancelled, probably due to another run taking precedence'

  if (
    item.timestamp
    && (item.type === 'review requested' || item.type === 'ci activity')
    && now - item.timestamp > STALE_NOTIFICATION_TIMEOUT
  ) {
    return `Stale ${item.type} (older than 2 days)`
  }

  return undefined
}

export interface ReactionBadge {
  emoji: string
  count: number
}

export function getReactionBadges(
  reactions: Record<string, number | string> | undefined,
): ReactionBadge[] {
  if (!reactions)
    return []

  const badges: ReactionBadge[] = []
  for (const [key, value] of Object.entries(reactions)) {
    if (key === 'total_count')
      continue
    const count = Number(value)
    const emoji = REACTIONS_MAP[key]
    if (emoji && count >= 3)
      badges.push({ emoji, count })
  }
  return badges
}

export function purgeExpiredDetailsCache(
  cache: Record<string, DetailsCacheEntry>,
  now = Date.now(),
): void {
  for (const [key, value] of Object.entries(cache)) {
    if (now - value.lastUpdated > DETAILS_CACHE_TIMEOUT)
      delete cache[key]
  }
}
