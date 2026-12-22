// @env browser

const SVG_NS = 'http://www.w3.org/2000/svg'

const ICON_PATHS = {
  chevronLeft: [
    'M9.78 12.78a.75.75 0 0 1-1.06 0L4.47 8.53a.75.75 0 0 1 0-1.06l4.25-4.25a.751.751 0 0 1 1.042.018.751.751 0 0 1 .018 1.042L6.06 8l3.72 3.72a.75.75 0 0 1 0 1.06Z',
  ],
  chevronRight: [
    'M6.22 3.22a.75.75 0 0 1 1.06 0l4.25 4.25a.75.75 0 0 1 0 1.06l-4.25 4.25a.751.751 0 0 1-1.042-.018.751.751 0 0 1-.018-1.042L9.94 8 6.22 4.28a.75.75 0 0 1 0-1.06Z',
  ],
  linkExternal: [
    'M3.75 2h3.5a.75.75 0 0 1 0 1.5h-3.5a.25.25 0 0 0-.25.25v8.5c0 .138.112.25.25.25h8.5a.25.25 0 0 0 .25-.25v-3.5a.75.75 0 0 1 1.5 0v3.5A1.75 1.75 0 0 1 12.25 14h-8.5A1.75 1.75 0 0 1 2 12.25v-8.5C2 2.784 2.784 2 3.75 2Zm6.854-1h4.146a.25.25 0 0 1 .25.25v4.146a.25.25 0 0 1-.427.177L13.03 4.03 9.28 7.78a.751.751 0 0 1-1.042-.018.751.751 0 0 1-.018-1.042l3.75-3.75-1.543-1.543A.25.25 0 0 1 10.604 1Z',
  ],
  close: [
    'M3.72 3.72a.75.75 0 0 1 1.06 0L8 6.94l3.22-3.22a.749.749 0 0 1 1.275.326.749.749 0 0 1-.215.734L9.06 8l3.22 3.22a.749.749 0 0 1-.326 1.275.749.749 0 0 1-.734-.215L8 9.06l-3.22 3.22a.751.751 0 0 1-1.042-.018.751.751 0 0 1-.018-1.042L6.94 8 3.72 4.78a.75.75 0 0 1 0-1.06Z',
  ],
  zoomIn: [
    'M3.75 7.5a.75.75 0 0 1 .75-.75h2.25V4.5a.75.75 0 0 1 1.5 0v2.25h2.25a.75.75 0 0 1 0 1.5H8.25v2.25a.75.75 0 0 1-1.5 0V8.25H4.5a.75.75 0 0 1-.75-.75Z',
    'M7.5 0a7.5 7.5 0 0 1 5.807 12.247l2.473 2.473a.749.749 0 0 1-.326 1.275.749.749 0 0 1-.734-.215l-2.473-2.473A7.5 7.5 0 1 1 7.5 0Zm0 1.5a6 6 0 1 0 0 12 6 6 0 0 0 0-12Z',
  ],
  zoomOut: [
    'M4.5 6.75a.75.75 0 0 0 0 1.5h6a.75.75 0 0 0 0-1.5h-6Z',
    'M7.5 0a7.5 7.5 0 0 1 5.807 12.247l2.473 2.473a.749.749 0 0 1-.326 1.275.749.749 0 0 1-.734-.215l-2.473-2.473A7.5 7.5 0 1 1 7.5 0Zm0 1.5a6 6 0 1 0 0 12 6 6 0 0 0 0-12Z',
  ],
} as const

export type LightboxIconName = keyof typeof ICON_PATHS

export function createIcon(name: LightboxIconName, size = 16): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg')
  svg.setAttribute('viewBox', '0 0 16 16')
  svg.setAttribute('width', String(size))
  svg.setAttribute('height', String(size))
  svg.setAttribute('aria-hidden', 'true')
  svg.setAttribute('fill', 'currentColor')

  for (const d of ICON_PATHS[name]) {
    const path = document.createElementNS(SVG_NS, 'path')
    path.setAttribute('d', d)
    svg.append(path)
  }

  return svg
}
