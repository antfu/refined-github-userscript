// @env browser

import type { CleanupFn } from '../../core/types'
import type { NotificationConfig } from './types'
import { isLightboxOpen } from '../image-lightbox/lightbox'

function bindAutoCloseButtons(
  buttons: readonly HTMLElement[],
  config: NotificationConfig,
  key: keyof NotificationConfig,
  clickAndClose: () => Promise<void>,
): CleanupFn {
  const onClick = async (): Promise<void> => {
    if (config[key]) {
      await new Promise<void>(resolve => setTimeout(resolve, 1000))
      await clickAndClose()
    }
  }

  for (const button of buttons)
    button.addEventListener('click', onClick)

  return () => {
    for (const button of buttons)
      button.removeEventListener('click', onClick)
  }
}

function createAutoCloseCheckbox(
  labelText: string,
  config: NotificationConfig,
  key: keyof NotificationConfig,
  writeConfig: () => void,
): HTMLLabelElement {
  const label = document.createElement('label')
  const input = document.createElement('input')
  label.classList.add('color-fg-muted')
  input.type = 'checkbox'
  input.checked = Boolean(config[key])
  input.addEventListener('change', () => {
    config[key] = input.checked
    writeConfig()
  })
  label.append(input, document.createTextNode(labelText))
  Object.assign(label.style, {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'end',
    gap: '5px',
    userSelect: 'none',
    fontWeight: '400',
  })
  return label
}

export function enhanceNotificationShelf(
  config: NotificationConfig,
  writeConfig: () => void,
): CleanupFn {
  const cleanups: CleanupFn[] = []

  function inject(): boolean {
    const shelf = document.querySelector('.js-notification-shelf')
    if (!shelf)
      return false

    const doneButton = shelf.querySelector<HTMLButtonElement>('button[aria-label="Done"]')
    if (!doneButton)
      return false

    const clickAndClose = async (): Promise<void> => {
      doneButton.click()
      await Promise.race([
        new Promise<void>((resolve) => {
          const observer = new MutationObserver(() => {
            resolve()
            observer.disconnect()
          })
          observer.observe(shelf, {
            childList: true,
            subtree: true,
            attributes: true,
          })
        }),
        new Promise<void>(resolve => setTimeout(resolve, 1000)),
      ])
      globalThis.close()
    }

    const onKeyDown = (event: KeyboardEvent): void => {
      if (isLightboxOpen())
        return

      if (event.altKey && event.key === 'x') {
        event.preventDefault()
        void clickAndClose()
      }
    }

    const fab = doneButton.cloneNode(true) as HTMLButtonElement
    fab.classList.remove('btn-sm')
    fab.classList.add('btn-hover-primary')
    fab.addEventListener('click', () => {
      void clickAndClose()
    })
    Object.assign(fab.style, {
      position: 'fixed',
      right: '25px',
      bottom: '25px',
      zIndex: '999',
      aspectRatio: '1/1',
      borderRadius: '50%',
    })

    const commentActions = document.querySelector('#partial-new-comment-form-actions')
    if (commentActions?.parentElement) {
      const key: keyof NotificationConfig = 'markDoneAfterComment'
      const label = createAutoCloseCheckbox(
        ' Mark done and close after comment',
        config,
        key,
        writeConfig,
      )
      const wrapper = document.createElement('div')
      wrapper.style.paddingBottom = '5px'
      wrapper.append(label)
      commentActions.parentElement.prepend(wrapper)

      const commentButton = commentActions.querySelector<HTMLButtonElement>('button.btn-primary[type="submit"]')
      const closeButton = commentActions.querySelector<HTMLElement>('[name="comment_and_close"]')
      const buttons = [commentButton, closeButton].filter((el): el is HTMLElement => el !== null)
      const unbindButtons = bindAutoCloseButtons(buttons, config, key, clickAndClose)

      cleanups.push(() => {
        wrapper.remove()
        unbindButtons()
      })
    }

    const mergeMessage = document.querySelector('.merge-message')
    if (mergeMessage) {
      const key: keyof NotificationConfig = 'markDoneAfterMerge'
      const label = createAutoCloseCheckbox(
        ' Mark done and close after merge',
        config,
        key,
        writeConfig,
      )
      mergeMessage.prepend(label)

      const buttons = [
        ...mergeMessage.querySelectorAll<HTMLButtonElement>('.js-auto-merge-box button'),
      ]
      const unbindButtons = bindAutoCloseButtons(buttons, config, key, clickAndClose)

      cleanups.push(() => {
        label.remove()
        unbindButtons()
      })
    }

    document.body.append(fab)
    document.addEventListener('keydown', onKeyDown)
    cleanups.push(() => {
      fab.remove()
      document.removeEventListener('keydown', onKeyDown)
    })

    return true
  }

  if (!inject()) {
    const turboBody = document.querySelector('[data-turbo-body]')
    if (turboBody) {
      const observer = new MutationObserver((mutationList) => {
        const found = mutationList.some(mutation =>
          mutation.type === 'childList'
          && [...mutation.addedNodes].some(
            node => node instanceof HTMLElement && node.classList.contains('js-notification-shelf'),
          ),
        )
        if (found) {
          inject()
          observer.disconnect()
        }
      })
      observer.observe(turboBody, { childList: true })
      cleanups.push(() => observer.disconnect())
    }
  }

  return () => {
    for (const fn of cleanups)
      fn()
    cleanups.length = 0
  }
}
