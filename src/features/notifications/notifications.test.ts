import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { resetOptions } from '../../core/options'
import { closeLightbox, openLightbox } from '../image-lightbox/lightbox'
import { DETAILS_CACHE_TIMEOUT, NOTIFICATIONS_STORAGE_KEY } from './constants'
import { notificationsFeature } from './index'
import {
  getExternalLinkTarget,
  getReactionBadges,
  getReasonMarkedDone,
  isArchivePage,
  isBotAppHref,
  isInboxView,
  isNotificationPage,
  purgeExpiredDetailsCache,
  stripUrlFragmentAndQuery,
  toGitHubApiUrl,
} from './rules'

describe('notifications rules', () => {
  it('detects notification pages, archive page, and inbox views', () => {
    expect(isNotificationPage(new URL('https://github.com/notifications'))).toBe(true)
    expect(isNotificationPage(new URL('https://github.com/notifications?query=is:unread'))).toBe(true)
    expect(isNotificationPage(new URL('https://github.com/antfu/demo'))).toBe(false)

    expect(isArchivePage(new URL('https://github.com/notifications/beta/archive'))).toBe(true)
    expect(isArchivePage(new URL('https://github.com/notifications'))).toBe(false)

    expect(isInboxView('')).toBe(true)
    expect(isInboxView('?query=is:unread')).toBe(true)
    expect(isInboxView('?query=is:done')).toBe(false)
    expect(isInboxView('?query=is:saved')).toBe(false)
  })

  it('transforms links, API URLs, bot hrefs, and reactions', () => {
    expect(stripUrlFragmentAndQuery('https://github.com/a/b/issues/1?foo=1#bar')).toBe('https://github.com/a/b/issues/1')
    expect(getExternalLinkTarget('https://github.com/notifications')).toBeUndefined()
    expect(getExternalLinkTarget('https://github.com/antfu/demo/issues/1')).toBe('_antfu_demo_issues_1')
    expect(isBotAppHref('/apps/renovate')).toBe(true)
    expect(isBotAppHref('https://github.com/apps/dependabot')).toBe(true)
    expect(isBotAppHref('https://github.com/antfu')).toBe(false)

    expect(toGitHubApiUrl('https://github.com/antfu/demo/issues/5')).toBe('https://api.github.com/repos/antfu/demo/issues/5')
    expect(toGitHubApiUrl('https://github.com/antfu/demo/pull/6')).toBe('https://api.github.com/repos/antfu/demo/pulls/6')
    expect(toGitHubApiUrl('https://github.com/antfu/demo/releases/tag/v1')).toBeUndefined()

    expect(getReactionBadges({
      '+1': 5,
      'heart': 3,
      '-1': 2,
      'total_count': 10,
    })).toEqual([
      { emoji: '👍', count: 5 },
      { emoji: '❤️', count: 3 },
    ])
  })

  it('evaluates all auto-mark-done rules accurately', () => {
    const now = 1_700_000_000_000
    const threeDaysAgo = now - 1000 * 60 * 60 * 24 * 3
    const oneHourAgo = now - 1000 * 60 * 60

    expect(getReasonMarkedDone({
      title: 'Fix bug',
      url: 'https://github.com/antfu/demo/issues/1',
      read: true,
      type: 'mention',
      isClosed: true,
      timestamp: oneHourAgo,
    }, now)).toBe('Closed / merged')

    expect(getReasonMarkedDone({
      title: 'Fix bug',
      url: 'https://github.com/antfu/demo/issues/1',
      read: false,
      type: 'subscribed',
      isClosed: true,
      timestamp: oneHourAgo,
    }, now)).toBe('Closed / merged')

    expect(getReasonMarkedDone({
      title: 'Fix bug',
      url: 'https://github.com/antfu/demo/issues/1',
      read: false,
      type: 'mention',
      isClosed: true,
      timestamp: oneHourAgo,
    }, now)).toBeUndefined()

    expect(getReasonMarkedDone({
      title: 'chore(deps): update dependency vitest to v5',
      url: 'https://github.com/antfu/demo/pull/2',
      read: false,
      type: 'subscribed',
      isClosed: false,
      timestamp: oneHourAgo,
    }, now)).toBe('Renovate bot | Dependabot')

    expect(getReasonMarkedDone({
      title: 'feat: add feature',
      url: 'https://github.com/antfu/demo/pull/3/files/abc..def',
      read: false,
      type: 'subscribed',
      isClosed: false,
      timestamp: oneHourAgo,
    }, now)).toBe('New commit pushed to PR')

    expect(getReasonMarkedDone({
      title: 'CI workflow run cancelled',
      url: 'https://github.com/antfu/demo/actions/runs/1',
      read: false,
      type: 'ci activity',
      isClosed: false,
      timestamp: oneHourAgo,
    }, now)).toContain('workflow run cancelled')

    expect(getReasonMarkedDone({
      title: 'Review my PR',
      url: 'https://github.com/antfu/demo/pull/4',
      read: false,
      type: 'review requested',
      isClosed: false,
      timestamp: threeDaysAgo,
    }, now)).toBe('Stale review requested (older than 2 days)')

    expect(getReasonMarkedDone({
      title: 'Review my PR',
      url: 'https://github.com/antfu/demo/pull/4',
      read: false,
      type: 'review requested',
      isClosed: false,
      timestamp: oneHourAgo,
    }, now)).toBeUndefined()
  })

  it('purges expired details cache entries', () => {
    const now = 1_700_000_000_000
    const cache = {
      fresh: { url: 'a', lastUpdated: now - 1000, subject: {} },
      stale: { url: 'b', lastUpdated: now - DETAILS_CACHE_TIMEOUT - 1, subject: {} },
    }
    purgeExpiredDetailsCache(cache, now)
    expect(Object.keys(cache)).toEqual(['fresh'])
  })
})

describe('notifications DOM & Alt+X lightbox guard', () => {
  beforeEach(() => {
    localStorage.clear()
    resetOptions()
  })

  afterEach(() => {
    closeLightbox()
    document.body.innerHTML = ''
    document.head.innerHTML = ''
    resetOptions()
    vi.restoreAllMocks()
  })

  it('enhances notifications list, strips bot avatars, and marks eligible non-starred rows done', () => {
    const doneClicked = vi.fn()
    const starredDoneClicked = vi.fn()

    document.body.innerHTML = `
      <div class="notifications-list-item">
        <a class="notification-list-item-link" href="https://github.com/antfu/demo/pull/10">
          <span class="color-fg-open"></span>
          <div>
            <div><span class="color-fg-muted">#10</span></div>
            <p class="markdown-title">chore(deps): bump vitest</p>
          </div>
        </a>
        <div class="d-md-flex">+3</div>
        <div class="AvatarStack"><div class="AvatarStack-body"><a href="/apps/dependabot">bot</a><a href="https://github.com/antfu">user</a></div></div>
        <div class="type-label">mention</div>
        <button type="submit" id="done-1"><span class="octicon-check"></span></button>
      </div>
      <div class="notifications-list-item notification-starred">
        <a class="notification-list-item-link" href="https://github.com/antfu/demo/pull/11">
          <span class="color-fg-closed"></span>
          <div>
            <div><span class="color-fg-muted">#11</span></div>
            <p class="markdown-title">chore(deps): bump eslint</p>
          </div>
        </a>
        <div class="AvatarStack"><div class="AvatarStack-body"></div></div>
        <div class="type-label">subscribed</div>
        <button type="submit" id="done-2"><span class="octicon-check"></span></button>
      </div>
    `

    document.querySelector('#done-1')!.addEventListener('click', doneClicked)
    document.querySelector('#done-2')!.addEventListener('click', starredDoneClicked)

    const cleanup = notificationsFeature.setup({
      url: new URL('https://github.com/notifications'),
    })

    expect(doneClicked).toHaveBeenCalledTimes(1)
    expect(starredDoneClicked).toHaveBeenCalledTimes(0)
    expect(document.querySelector('a[href="/apps/dependabot"]')).toBeNull()
    expect(document.querySelector('.d-md-flex')).toBeNull()
    expect(document.querySelector('.type-label')?.classList.contains('color-fg-open')).toBe(true)

    cleanup?.()
  })

  it('injects shelf FAB and guards Alt+X while the image lightbox is open', () => {
    const closeSpy = vi.spyOn(globalThis, 'close').mockImplementation(() => {})
    const doneSpy = vi.fn()

    document.body.innerHTML = `
      <div class="js-notification-shelf">
        <button type="button" aria-label="Done" class="btn btn-sm">Done</button>
      </div>
      <div>
        <div id="partial-new-comment-form-actions">
          <button type="submit" class="btn-primary">Comment</button>
        </div>
      </div>
      <div class="merge-message">
        <div class="js-auto-merge-box"><button type="button">Merge</button></div>
      </div>
    `

    const shelfDone = document.querySelector<HTMLButtonElement>('.js-notification-shelf button[aria-label="Done"]')!
    shelfDone.addEventListener('click', doneSpy)

    const cleanup = notificationsFeature.setup({
      url: new URL('https://github.com/antfu/demo/pull/42'),
    })

    // FAB injected at z-index 999
    const fab = document.querySelector<HTMLButtonElement>('button.btn-hover-primary')
    expect(fab).toBeTruthy()
    expect(fab?.style.zIndex).toBe('999')

    // Checkbox persists config to legacy localStorage key
    const commentCheckbox = document.querySelector<HTMLInputElement>('input[type="checkbox"]')!
    commentCheckbox.checked = true
    commentCheckbox.dispatchEvent(new Event('change'))
    expect(JSON.parse(localStorage.getItem(NOTIFICATIONS_STORAGE_KEY) || '{}')).toEqual({
      markDoneAfterComment: true,
    })

    // While image lightbox is open, Alt+X MUST NOT fire
    const dummyImg = document.createElement('img')
    openLightbox([
      {
        element: dummyImg,
        src: 'https://github.com/user-attachments/assets/a1',
        openUrl: 'https://github.com/user-attachments/assets/a1',
        title: 'Test',
        segments: ['Test'],
        alt: 'Test',
      },
    ], 0, undefined)

    document.dispatchEvent(new KeyboardEvent('keydown', {
      key: 'x',
      altKey: true,
      bubbles: true,
      cancelable: true,
    }))
    expect(doneSpy).toHaveBeenCalledTimes(0)

    // After closing lightbox, Alt+X fires normally
    closeLightbox()
    document.dispatchEvent(new KeyboardEvent('keydown', {
      key: 'x',
      altKey: true,
      bubbles: true,
      cancelable: true,
    }))
    expect(doneSpy).toHaveBeenCalledTimes(1)

    cleanup?.()
    expect(document.querySelector('button.btn-hover-primary')).toBeNull()
    expect(closeSpy).toBeDefined()
  })
})
