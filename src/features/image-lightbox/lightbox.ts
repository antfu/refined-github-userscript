// @env browser

import type { LightboxImageItem } from './types'
import {
  LIGHTBOX_CLASS,
  LIGHTBOX_OPEN_CLASS,
  MARKDOWN_BODY_SELECTOR,
  TITLE_SEPARATOR,
} from './constants'
import { collectLightboxItems, isEligibleLightboxImage } from './helpers'
import { createIcon } from './icons'

interface ActiveLightboxState {
  dialog: HTMLElement
  counterElement: HTMLElement
  titleElement: HTMLElement
  zoomButton: HTMLButtonElement
  openLink: HTMLAnchorElement
  previousButton: HTMLButtonElement
  nextButton: HTMLButtonElement
  navigationHintElement: HTMLElement
  stageElement: HTMLElement
  imageElement: HTMLImageElement
  items: LightboxImageItem[]
  index: number
  zoomed: boolean
  previousFocus: HTMLElement | undefined
  handleKeydown: (event: KeyboardEvent) => void
}

let activeLightbox: ActiveLightboxState | undefined

export function isLightboxOpen(): boolean {
  return activeLightbox !== undefined
}

function createEl<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag)
  if (className)
    el.className = className
  return el
}

function renderTitle(titleElement: HTMLElement, item: LightboxImageItem): void {
  titleElement.replaceChildren()
  titleElement.title = item.title

  if (item.segments.length === 0) {
    titleElement.hidden = true
    return
  }

  titleElement.hidden = false
  for (const [index, segment] of item.segments.entries()) {
    if (index > 0) {
      const separator = createEl('span', `${LIGHTBOX_CLASS}-separator`)
      separator.textContent = TITLE_SEPARATOR
      titleElement.append(separator)
    }

    const span = createEl(
      'span',
      index === item.segments.length - 1
        ? `${LIGHTBOX_CLASS}-segment-last`
        : undefined,
    )
    span.textContent = segment
    titleElement.append(span)
  }
}

function applyZoomState(state: ActiveLightboxState, zoomed: boolean): void {
  state.zoomed = zoomed
  state.stageElement.classList.toggle(`${LIGHTBOX_CLASS}-zoomed`, zoomed)
  state.zoomButton.replaceChildren(createIcon(zoomed ? 'zoomOut' : 'zoomIn'))
  state.zoomButton.setAttribute('aria-label', zoomed ? 'Zoom out' : 'Zoom in')
  state.zoomButton.title = zoomed ? 'Fit to viewport' : 'Zoom in'
  state.zoomButton.setAttribute('aria-pressed', String(zoomed))

  if (!zoomed) {
    state.imageElement.style.width = ''
    state.stageElement.scrollTo?.(0, 0)
    return
  }

  const stageRect = state.stageElement.getBoundingClientRect()
  const { naturalWidth, naturalHeight } = state.imageElement
  if (
    naturalWidth > 0
    && naturalHeight > 0
    && naturalWidth <= stageRect.width - 64
    && naturalHeight <= stageRect.height - 64
  ) {
    state.imageElement.style.width = `${Math.round(naturalWidth * 1.5)}px`
  }
  else {
    state.imageElement.style.width = ''
  }
}

function renderActiveItem(state: ActiveLightboxState): void {
  const item = state.items[state.index]
  if (!item)
    return

  applyZoomState(state, false)

  state.imageElement.src = item.src
  state.imageElement.alt = item.title || item.alt || 'Lightbox image'
  state.counterElement.textContent = `${state.index + 1} / ${state.items.length}`
  renderTitle(state.titleElement, item)

  state.openLink.href = item.openUrl
  const hasMultiple = state.items.length > 1
  state.previousButton.hidden = !hasMultiple
  state.nextButton.hidden = !hasMultiple
  state.navigationHintElement.hidden = !hasMultiple

  state.dialog.setAttribute(
    'aria-label',
    item.title
      ? `Image lightbox: ${item.title}`
      : 'Image lightbox',
  )
}

function stepLightbox(delta: number): void {
  if (!activeLightbox || activeLightbox.items.length <= 1)
    return

  const count = activeLightbox.items.length
  activeLightbox.index = (activeLightbox.index + delta + count) % count
  renderActiveItem(activeLightbox)
}

export function closeLightbox(): void {
  if (!activeLightbox)
    return

  const state = activeLightbox
  activeLightbox = undefined

  globalThis.removeEventListener('keydown', state.handleKeydown, { capture: true })
  document.documentElement.classList.remove(LIGHTBOX_OPEN_CLASS)
  state.dialog.remove()

  if (state.previousFocus?.isConnected)
    state.previousFocus.focus({ preventScroll: true })
}

function createKbd(text: string): HTMLElement {
  const kbd = createEl('kbd', `${LIGHTBOX_CLASS}-kbd`)
  kbd.textContent = text
  return kbd
}

function trapDialogFocus(
  event: KeyboardEvent,
  candidates: readonly HTMLElement[],
): void {
  const focusables = candidates.filter(el => !el.hidden)
  if (focusables.length === 0)
    return

  const current = document.activeElement instanceof HTMLElement
    ? document.activeElement
    : undefined
  const currentIndex = current
    ? focusables.indexOf(current)
    : -1
  const delta = event.shiftKey
    ? -1
    : 1
  const nextIndex = currentIndex === -1
    ? (event.shiftKey
        ? focusables.length - 1
        : 0)
    : (currentIndex + delta + focusables.length) % focusables.length

  event.preventDefault()
  event.stopPropagation()
  focusables[nextIndex].focus()
}

function handleLightboxNavigationKey(event: KeyboardEvent): void {
  if (!activeLightbox || activeLightbox.items.length <= 1)
    return

  if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey)
    return

  if (event.key === 'ArrowLeft') {
    event.preventDefault()
    event.stopPropagation()
    stepLightbox(-1)
  }
  else if (event.key === 'ArrowRight') {
    event.preventDefault()
    event.stopPropagation()
    stepLightbox(1)
  }
}

export function openLightbox(
  items: LightboxImageItem[],
  startIndex: number,
  triggerElement: HTMLElement | undefined,
): void {
  closeLightbox()

  const counterElement = createEl('span', `${LIGHTBOX_CLASS}-counter`)
  const titleElement = createEl('div', `${LIGHTBOX_CLASS}-title`)

  const zoomButton = createEl('button', `${LIGHTBOX_CLASS}-button ${LIGHTBOX_CLASS}-button-icon`)
  zoomButton.type = 'button'

  const openLink = createEl('a', `${LIGHTBOX_CLASS}-button`)
  openLink.target = '_blank'
  openLink.rel = 'noopener noreferrer'
  openLink.setAttribute('aria-label', 'Open image in new tab')
  const openLabel = createEl('span', `${LIGHTBOX_CLASS}-open-label`)
  openLabel.textContent = 'Open in new tab'
  openLink.append(createIcon('linkExternal'), openLabel)

  const closeButton = createEl('button', `${LIGHTBOX_CLASS}-button ${LIGHTBOX_CLASS}-button-icon`)
  closeButton.type = 'button'
  closeButton.setAttribute('aria-label', 'Close lightbox')
  closeButton.title = 'Close (Esc)'
  closeButton.append(createIcon('close'))

  const imageElement = createEl('img', `${LIGHTBOX_CLASS}-image`)
  imageElement.draggable = false

  const stageElement = createEl('div', `${LIGHTBOX_CLASS}-stage`)
  stageElement.append(imageElement)

  const previousButton = createEl('button', `${LIGHTBOX_CLASS}-nav ${LIGHTBOX_CLASS}-prev`)
  previousButton.type = 'button'
  previousButton.setAttribute('aria-label', 'Previous image')
  previousButton.title = 'Previous (←)'
  previousButton.append(createIcon('chevronLeft', 22))

  const nextButton = createEl('button', `${LIGHTBOX_CLASS}-nav ${LIGHTBOX_CLASS}-next`)
  nextButton.type = 'button'
  nextButton.setAttribute('aria-label', 'Next image')
  nextButton.title = 'Next (→)'
  nextButton.append(createIcon('chevronRight', 22))

  const navigationHintElement = createEl('span', `${LIGHTBOX_CLASS}-hint`)
  const navText = createEl('span')
  navText.textContent = 'Navigate'
  navigationHintElement.append(createKbd('←'), createKbd('→'), navText)

  const zoomHint = createEl('span', `${LIGHTBOX_CLASS}-hint`)
  zoomHint.textContent = 'Click image to zoom'

  const closeHint = createEl('span', `${LIGHTBOX_CLASS}-hint`)
  const closeText = createEl('span')
  closeText.textContent = 'Close'
  closeHint.append(createKbd('Esc'), closeText)

  const meta = createEl('div', `${LIGHTBOX_CLASS}-meta`)
  meta.append(counterElement, titleElement)

  const actions = createEl('div', `${LIGHTBOX_CLASS}-actions`)
  actions.append(zoomButton, openLink, closeButton)

  const header = createEl('div', `${LIGHTBOX_CLASS}-header`)
  header.append(meta, actions)

  const footer = createEl('div', `${LIGHTBOX_CLASS}-footer`)
  footer.append(navigationHintElement, zoomHint, closeHint)

  const dialog = createEl('div', LIGHTBOX_CLASS)
  dialog.setAttribute('role', 'dialog')
  dialog.setAttribute('aria-modal', 'true')
  dialog.setAttribute('aria-label', 'Image lightbox')
  dialog.tabIndex = -1
  dialog.append(header, stageElement, previousButton, nextButton, footer)

  const handleKeydown = (event: KeyboardEvent): void => {
    if (!activeLightbox)
      return

    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      closeLightbox()
      return
    }

    if (event.key === 'Tab') {
      trapDialogFocus(event, [
        zoomButton,
        openLink,
        closeButton,
        previousButton,
        nextButton,
      ])
      return
    }

    handleLightboxNavigationKey(event)
  }

  const state: ActiveLightboxState = {
    dialog,
    counterElement,
    titleElement,
    zoomButton,
    openLink,
    previousButton,
    nextButton,
    navigationHintElement,
    stageElement,
    imageElement,
    items,
    index: startIndex,
    zoomed: false,
    previousFocus: triggerElement,
    handleKeydown,
  }

  closeButton.addEventListener('click', closeLightbox)
  previousButton.addEventListener('click', () => stepLightbox(-1))
  nextButton.addEventListener('click', () => stepLightbox(1))
  zoomButton.addEventListener('click', () => applyZoomState(state, !state.zoomed))
  imageElement.addEventListener('click', (event) => {
    event.stopPropagation()
    applyZoomState(state, !state.zoomed)
  })
  stageElement.addEventListener('click', (event) => {
    if (event.target === stageElement)
      closeLightbox()
  })

  document.documentElement.classList.add(LIGHTBOX_OPEN_CLASS)
  activeLightbox = state
  renderActiveItem(state)

  document.body.append(dialog)
  globalThis.addEventListener('keydown', handleKeydown, { capture: true })

  requestAnimationFrame(() => {
    dialog.classList.add(`${LIGHTBOX_CLASS}-visible`)
  })
  dialog.focus({ preventScroll: true })
}

function isAlteredClick(event: MouseEvent): boolean {
  return event.metaKey || event.ctrlKey || event.altKey || event.shiftKey
}

export function handleImageClick(event: MouseEvent): void {
  if (event.defaultPrevented || event.button !== 0 || isAlteredClick(event))
    return

  const target = event.target
  if (!(target instanceof HTMLImageElement))
    return

  const container = target.closest(MARKDOWN_BODY_SELECTOR)
  if (!container || !isEligibleLightboxImage(target, container))
    return

  const items = collectLightboxItems(container)
  const index = items.findIndex(item => item.element === target)
  if (index === -1)
    return

  event.preventDefault()
  event.stopPropagation()

  const trigger = target.closest<HTMLElement>('a[href]')
    ?? (document.activeElement instanceof HTMLElement
      ? document.activeElement
      : undefined)

  openLightbox(items, index, trigger)
}
