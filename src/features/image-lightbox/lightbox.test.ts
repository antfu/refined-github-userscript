import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { LIGHTBOX_ACTIVE_CLASS, LIGHTBOX_CLASS, LIGHTBOX_OPEN_CLASS } from './constants'
import { imageLightboxFeature, isImageLightboxPage } from './index'
import { closeLightbox, isLightboxOpen } from './lightbox'

describe('image-lightbox feature & DOM interaction', () => {
  let cleanup: (() => void) | undefined

  beforeEach(() => {
    document.body.innerHTML = `
      <div class="markdown-body">
        <div class="markdown-heading"><h3>Appearance Settings (/settings/appearance)</h3></div>
        <table>
          <thead>
            <tr><th>Theme</th><th>Before</th><th>After</th></tr>
          </thead>
          <tbody>
            <tr>
              <td>Light</td>
              <td><a id="link-1" href="https://github.com/user-attachments/assets/img-1"><img id="img-1" src="https://github.com/user-attachments/assets/img-1" alt="Image"></a></td>
              <td><a id="link-2" href="https://github.com/user-attachments/assets/img-2"><img id="img-2" src="https://github.com/user-attachments/assets/img-2" alt="Image"></a></td>
            </tr>
          </tbody>
        </table>
        <p><a id="docs-link" href="https://example.com/docs"><img id="docs-img" src="https://github.com/user-attachments/assets/docs" alt="Docs"></a></p>
      </div>
    `
    const result = imageLightboxFeature.setup({
      url: new URL('https://github.com/antfu/demo/pull/42'),
    })
    cleanup = typeof result === 'function'
      ? result
      : undefined
  })

  afterEach(() => {
    cleanup?.()
    cleanup = undefined
    closeLightbox()
    document.body.innerHTML = ''
    document.head.innerHTML = ''
  })

  it('matches PR and Issue pages only', () => {
    expect(isImageLightboxPage(new URL('https://github.com/antfu/demo/pull/42'))).toBe(true)
    expect(isImageLightboxPage(new URL('https://github.com/antfu/demo/pull/42/files'))).toBe(true)
    expect(isImageLightboxPage(new URL('https://github.com/antfu/demo/issues/100'))).toBe(true)
    expect(isImageLightboxPage(new URL('https://github.com/notifications'))).toBe(false)
    expect(isImageLightboxPage(new URL('https://github.com/antfu/demo/pulls'))).toBe(false)
  })

  it('opens on eligible image click, navigates with keyboard, toggles zoom, traps Tab, and restores focus on Escape', () => {
    expect(document.documentElement.classList.contains(LIGHTBOX_ACTIVE_CLASS)).toBe(true)

    const img1 = document.querySelector<HTMLImageElement>('#img-1')!
    const link1 = document.querySelector<HTMLAnchorElement>('#link-1')!
    link1.focus()

    img1.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 }))

    expect(isLightboxOpen()).toBe(true)
    expect(document.documentElement.classList.contains(LIGHTBOX_OPEN_CLASS)).toBe(true)

    const dialog = document.querySelector<HTMLElement>(`.${LIGHTBOX_CLASS}`)!
    expect(dialog).toBeTruthy()
    expect(dialog.getAttribute('role')).toBe('dialog')
    expect(dialog.getAttribute('aria-modal')).toBe('true')
    expect(dialog.querySelector(`.${LIGHTBOX_CLASS}-counter`)?.textContent).toBe('1 / 2')
    expect(dialog.querySelector(`.${LIGHTBOX_CLASS}-title`)?.textContent).toBe('Appearance Settings · Light · Before')

    // ArrowRight moves to second image
    globalThis.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }))
    expect(dialog.querySelector(`.${LIGHTBOX_CLASS}-counter`)?.textContent).toBe('2 / 2')
    expect(dialog.querySelector(`.${LIGHTBOX_CLASS}-title`)?.textContent).toBe('Appearance Settings · Light · After')

    // ArrowLeft moves back
    globalThis.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true, cancelable: true }))
    expect(dialog.querySelector(`.${LIGHTBOX_CLASS}-counter`)?.textContent).toBe('1 / 2')

    // Click image toggles zoom
    const stage = dialog.querySelector<HTMLElement>(`.${LIGHTBOX_CLASS}-stage`)!
    const stageImg = dialog.querySelector<HTMLImageElement>(`.${LIGHTBOX_CLASS}-image`)!
    stageImg.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    expect(stage.classList.contains(`${LIGHTBOX_CLASS}-zoomed`)).toBe(true)
    stageImg.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    expect(stage.classList.contains(`${LIGHTBOX_CLASS}-zoomed`)).toBe(false)

    // Tab focus trap cycles inside dialog
    globalThis.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }))
    expect(dialog.contains(document.activeElement)).toBe(true)

    // Escape closes dialog and restores focus
    globalThis.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
    expect(isLightboxOpen()).toBe(false)
    expect(document.querySelector(`.${LIGHTBOX_CLASS}`)).toBeNull()
    expect(document.documentElement.classList.contains(LIGHTBOX_OPEN_CLASS)).toBe(false)
    expect(document.activeElement).toBe(link1)
  })

  it('does not hijack modifier clicks, middle clicks, or non-image web links', () => {
    const img1 = document.querySelector<HTMLImageElement>('#img-1')!
    img1.dispatchEvent(new MouseEvent('click', {
      bubbles: true,
      cancelable: true,
      button: 0,
      metaKey: true,
    }))
    expect(isLightboxOpen()).toBe(false)

    img1.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 1 }))
    expect(isLightboxOpen()).toBe(false)

    const docsImg = document.querySelector<HTMLImageElement>('#docs-img')!
    docsImg.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 }))
    expect(isLightboxOpen()).toBe(false)
  })
})
