export const NOTIFICATIONS_NAME = 'Refined GitHub Notifications'
export const NOTIFICATIONS_STYLE_ID = 'notifications'
export const NOTIFICATIONS_STORAGE_KEY = 'refined-github-notifications'
export const NOTIFICATIONS_DETAILS_CACHE_KEY = 'refined-github-notifications:details-cache'
export const NOTIFICATIONS_CHANNEL_NAME = 'refined-github-notifications'
export const GITHUB_TOKEN_STORAGE_KEY = 'github_token'

export const DETAILS_CACHE_TIMEOUT = 1000 * 60 * 60 * 6
export const STALE_NOTIFICATION_TIMEOUT = 1000 * 60 * 60 * 24 * 2

export const REACTIONS_MAP: Record<string, string> = {
  '+1': '👍',
  '-1': '👎',
  'laugh': '😄',
  'hooray': '🎉',
  'confused': '😕',
  'heart': '❤️',
  'rocket': '🚀',
  'eyes': '👀',
}

export const OPTION_AUTO_MARK_DONE = 'rgn_auto_mark_done'
export const OPTION_HIDE_CHECKBOX = 'rgn_hide_checkbox'
export const OPTION_HIDE_ISSUE_NUMBER = 'rgn_hide_issue_number'
export const OPTION_HIDE_EMPTY_INBOX_IMAGE = 'rgn_hide_empty_inbox_image'
export const OPTION_ENHANCE_NOTIFICATION_SHELF = 'rgn_enhance_notification_shelf'
export const OPTION_SHOW_DETAILS = 'rgn_show_details'
export const OPTION_SHOW_REACTIONS = 'rgn_show_reactions'
