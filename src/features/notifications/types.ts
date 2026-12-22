export type NotificationStatus = 'open' | 'done' | 'closed' | 'muted' | 'unknown'

export interface NotificationItem {
  title: string
  el: HTMLElement
  url: string
  urlBare: string
  read: boolean
  starred: boolean
  type: string
  status: NotificationStatus
  isClosed: boolean
  timestamp: number | undefined
  markDone: () => void
}

export interface NotificationConfig {
  markDoneAfterComment?: boolean
  markDoneAfterMerge?: boolean
}

interface GitHubIssueUser {
  login?: string
  html_url?: string
  avatar_url?: string
}

export interface GitHubIssueSubject {
  body?: string | null
  created_at?: string
  repository?: {
    full_name?: string
  }
  user?: GitHubIssueUser | null
  reactions?: Record<string, number | string>
}

export interface DetailsCacheEntry {
  url: string
  lastUpdated: number
  subject: GitHubIssueSubject
  bodyHtml?: string
}

export interface NotificationStyleOptions {
  hideCheckbox: boolean
  enhanceNotificationShelf: boolean
  hideEmptyInboxImage: boolean
}
