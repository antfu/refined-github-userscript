export const LIGHTBOX_STYLE_ID = 'image-lightbox'
export const LIGHTBOX_CLASS = 'rgu-image-lightbox'
export const LIGHTBOX_ACTIVE_CLASS = 'rgu-image-lightbox-active'
export const LIGHTBOX_OPEN_CLASS = 'rgu-image-lightbox-open'

const MARKDOWN_BODY_SELECTORS = [
  '.markdown-body',
  '[data-testid="markdown-body"]',
] as const

export const MARKDOWN_BODY_SELECTOR = MARKDOWN_BODY_SELECTORS.join(', ')

export const TITLE_SEPARATOR = ' · '

export const HEADING_SELECTOR = 'h1, h2, h3, h4, h5, h6'
export const BLOCK_CONTAINER_SELECTOR = 'p, li, blockquote, div'

export const IMAGE_EXTENSION_PATTERN = /\.(?:png|jpe?g|gif|webp|avif|bmp|ico|tiff?|heic|svg)$/i

export const GITHUB_IMAGE_HOSTS = new Set([
  'user-images.githubusercontent.com',
  'private-user-images.githubusercontent.com',
  'camo.githubusercontent.com',
  'raw.githubusercontent.com',
  'cloud.githubusercontent.com',
  'objects.githubusercontent.com',
])

export const BADGE_HOSTS = new Set([
  'img.shields.io',
  'shields.io',
  'badgen.net',
  'flat.badgen.net',
  'badge.fury.io',
])

export const GITHUB_ASSET_PATH_PATTERNS = [
  /^\/user-attachments\/assets\/.+/i,
  /^\/[^/]+\/[^/]+\/assets\/.+/i,
  /^\/[^/]+\/[^/]+\/raw\/.+/i,
  /^\/[^/]+\/[^/]+\/blob\/.+\.(?:png|jpe?g|gif|webp|avif|bmp|ico|tiff?|heic|svg)$/i,
]

export const GENERIC_ALT_PATTERNS = [
  /^(?:image|img|photo|picture|screen\s?shot|capture|attachment|preview|untitled|figure)(?:(?:\s*[#\-_]\s*|\s+)\d+|\d+)?(?:\.[0-9a-z]{2,5})?$/i,
  /^(?:screen\s?shot|cleanshot|pasted\s+image|scr|img)[\s\-_]+\d{4}[\s\-._]\d{2}[\s\-._]\d{2}/i,
  /^(?:img|dsc|pxl|scr)[-_]\d{3,}/i,
  /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}(?:\.[0-9a-z]{2,5})?$/i,
  /^[\da-f]{16,}(?:\.[0-9a-z]{2,5})?$/i,
]

export const MAX_TABLE_COLSPAN = 64
export const MAX_TABLE_GRID_WRITES = 10_000
