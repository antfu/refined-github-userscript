// @env browser

import { defineFeature } from '../../core/feature'
import { injectStyle } from '../../core/style'
import { LIGHTBOX_ACTIVE_CLASS, LIGHTBOX_STYLE_ID } from './constants'
import { closeLightbox, handleImageClick } from './lightbox'
import { IMAGE_LIGHTBOX_CSS } from './styles'

const PR_OR_ISSUE_PATH_PATTERN = /^\/[^/]+\/[^/]+\/(?:(?:pull|issues)\/\d+(?:\/.*)?|issues\/new)$/

export function isImageLightboxPage(url: URL): boolean {
  return PR_OR_ISSUE_PATH_PATTERN.test(url.pathname)
}

export const imageLightboxFeature = defineFeature({
  id: 'image-lightbox',
  name: 'Image Lightbox',
  description: 'Click images in PRs and Issues to view in a keyboard-accessible lightbox with smart breadcrumb titles.',
  optionKey: 'rgu_feature_image_lightbox',
  match: isImageLightboxPage,
  setup() {
    const removeStyle = injectStyle(LIGHTBOX_STYLE_ID, IMAGE_LIGHTBOX_CSS)
    document.documentElement.classList.add(LIGHTBOX_ACTIVE_CLASS)
    document.addEventListener('click', handleImageClick, { capture: true })

    return () => {
      document.removeEventListener('click', handleImageClick, { capture: true })
      document.documentElement.classList.remove(LIGHTBOX_ACTIVE_CLASS)
      closeLightbox()
      removeStyle()
    }
  },
})
