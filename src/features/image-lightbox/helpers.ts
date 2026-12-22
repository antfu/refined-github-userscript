import type {
  ImageTitleContext,
  ImageUrlCandidates,
  LightboxImageEligibilityInput,
  LightboxImageItem,
  TableCellLabels,
  TableCellModel,
  TableModel,
  TableRowModel,
} from './types'
import {
  BADGE_HOSTS,
  BLOCK_CONTAINER_SELECTOR,
  GENERIC_ALT_PATTERNS,
  GITHUB_ASSET_PATH_PATTERNS,
  GITHUB_IMAGE_HOSTS,
  HEADING_SELECTOR,
  IMAGE_EXTENSION_PATTERN,
  LIGHTBOX_CLASS,
  MARKDOWN_BODY_SELECTOR,
  MAX_TABLE_COLSPAN,
  MAX_TABLE_GRID_WRITES,
  TITLE_SEPARATOR,
} from './constants'

function normalizeWhitespace(text: string): string {
  return text.replaceAll(/\s+/g, ' ').trim()
}

function nonEmpty(value: string | null | undefined): string | undefined {
  return value && value.length > 0
    ? value
    : undefined
}

function tryParseUrl(raw: string, baseUrl = 'https://github.com'): URL | undefined {
  try {
    return new URL(raw, baseUrl)
  }
  catch {
    return undefined
  }
}

function normalizeUrlForComparison(
  raw: string | undefined,
  baseUrl: string,
): string | undefined {
  if (!raw)
    return undefined

  const trimmed = raw.trim()
  if (!trimmed)
    return undefined

  const parsed = tryParseUrl(trimmed, baseUrl)
  if (!parsed)
    return trimmed

  parsed.hash = ''
  return parsed.href
}

function isBadgeOrIconUrl(
  rawUrl: string,
  baseUrl = 'https://github.com',
): boolean {
  const parsed = tryParseUrl(rawUrl, baseUrl)
  if (!parsed)
    return false

  const host = parsed.hostname.toLowerCase()
  if (host === 'avatars.githubusercontent.com' || BADGE_HOSTS.has(host))
    return true

  return host === 'github.githubassets.com' && parsed.pathname.includes('/images/icons/emoji/')
}

export function isImageAnchorHref(
  href: string,
  imageUrls: ImageUrlCandidates,
  baseUrl = 'https://github.com',
): boolean {
  const trimmed = href.trim()
  if (!trimmed || trimmed === '#' || /^data:image\//i.test(trimmed))
    return true

  const normalizedHref = normalizeUrlForComparison(trimmed, baseUrl)
  const candidates = [
    imageUrls.currentSrc,
    imageUrls.src,
    imageUrls.canonicalSrc,
  ]
    .map(candidate => normalizeUrlForComparison(candidate, baseUrl))
    .filter((value): value is string => value !== undefined)

  if (normalizedHref && candidates.includes(normalizedHref))
    return true

  const parsed = tryParseUrl(trimmed, baseUrl)
  if (!parsed || (parsed.protocol !== 'http:' && parsed.protocol !== 'https:'))
    return false

  const host = parsed.hostname.toLowerCase()
  if (
    GITHUB_IMAGE_HOSTS.has(host)
    || /^github-production-user-asset-[^.]+\.s3\.amazonaws\.com$/.test(host)
  ) {
    return true
  }

  if (host === 'github.com' || host.endsWith('.github.com')) {
    if (GITHUB_ASSET_PATH_PATTERNS.some(pattern => pattern.test(parsed.pathname)))
      return true

    const rawParameter = parsed.searchParams.get('raw')
    if ((rawParameter === 'true' || rawParameter === '1') && IMAGE_EXTENSION_PATTERN.test(parsed.pathname))
      return true
  }

  return IMAGE_EXTENSION_PATTERN.test(parsed.pathname)
}

function isTinyOrBadgeDimensions(width: number, height: number): boolean {
  if (width <= 0 || height <= 0)
    return false

  return (width <= 32 && height <= 32) || (height <= 24 && width <= 240)
}

function hasExcludedImageClass(classNames: readonly string[] | undefined): boolean {
  if (!classNames)
    return false

  return classNames.some(name => name === 'emoji' || name === 'avatar' || name.startsWith('avatar-'))
}

function hasTinyImageDimensions(input: LightboxImageEligibilityInput): boolean {
  const renderedWidth = input.renderedWidth ?? 0
  const renderedHeight = input.renderedHeight ?? 0
  if (isTinyOrBadgeDimensions(renderedWidth, renderedHeight))
    return true

  const naturalWidth = input.naturalWidth ?? 0
  const naturalHeight = input.naturalHeight ?? 0
  return renderedWidth === 0
    && renderedHeight === 0
    && isTinyOrBadgeDimensions(naturalWidth, naturalHeight)
}

export function isEligibleLightboxImageInfo(
  input: LightboxImageEligibilityInput,
): boolean {
  if (
    !input.inMarkdownBody
    || input.inEmojiElement === true
    || input.inInteractiveControl === true
    || input.isHidden === true
  ) {
    return false
  }

  const activeSource = (nonEmpty(input.currentSrc) ?? input.src).trim()
  if (!activeSource || hasExcludedImageClass(input.classNames))
    return false

  const baseUrl = input.baseUrl ?? 'https://github.com'
  if (
    isBadgeOrIconUrl(activeSource, baseUrl)
    || (Boolean(input.canonicalSrc) && isBadgeOrIconUrl(input.canonicalSrc!, baseUrl))
  ) {
    return false
  }

  if (
    input.anchorHref !== undefined
    && !isImageAnchorHref(
      input.anchorHref,
      {
        src: input.src,
        currentSrc: input.currentSrc,
        canonicalSrc: input.canonicalSrc,
      },
      baseUrl,
    )
  ) {
    return false
  }

  return !hasTinyImageDimensions(input)
}

function isParentheticalNoise(inner: string): boolean {
  const trimmed = inner.trim()
  if (!trimmed || trimmed.startsWith('/') || trimmed.includes('://'))
    return true

  if (/[&?][^\s&=?]+=/.test(trimmed))
    return true

  return /^\.{0,2}\/[\w\-./]+$/.test(trimmed)
    || /^[\w\-.]+(?:\/[\w\-.]+)+\.[0-9a-z]{1,6}$/i.test(trimmed)
}

export function cleanHeadingText(raw: string): string {
  let text = normalizeWhitespace(raw)
  if (!text)
    return ''

  // Strip trailing parenthetical route/URL/file noise in O(n) without regex backtracking
  if (text.endsWith(')')) {
    const openIndex = text.lastIndexOf('(')
    if (openIndex > 0 && text.indexOf(')', openIndex) === text.length - 1) {
      const prefix = text.slice(0, openIndex).trim()
      const inner = text.slice(openIndex + 1, -1)
      if (prefix && isParentheticalNoise(inner))
        text = prefix
    }
  }

  return text.replace(/[:：]\s*$/, '').trim()
}

export function isGenericAltText(alt: string): boolean {
  const cleaned = normalizeWhitespace(alt)
  if (!cleaned)
    return true

  return GENERIC_ALT_PATTERNS.some(pattern => pattern.test(cleaned))
}

function dedupeTitleSegments(
  rawSegments: ReadonlyArray<string | undefined>,
): string[] {
  const result: string[] = []
  const seen = new Set<string>()

  for (const raw of rawSegments) {
    if (!raw)
      continue

    const cleaned = normalizeWhitespace(raw)
    if (!cleaned)
      continue

    const key = cleaned.toLowerCase()
    if (seen.has(key))
      continue

    seen.add(key)
    result.push(cleaned)
  }

  return result
}

interface PlacedCell {
  cell: TableCellModel
  rowIndex: number
  colStart: number
  colSpan: number
}

function placeCellInGrid(
  grid: Array<Map<number, PlacedCell>>,
  placed: PlacedCell,
  rowSpan: number,
  totalWrites: number,
): number | undefined {
  let writes = totalWrites
  for (let deltaRow = 0; deltaRow < rowSpan; deltaRow++) {
    const targetRow = placed.rowIndex + deltaRow
    let rowMap = grid[targetRow]
    if (!rowMap) {
      rowMap = new Map()
      grid[targetRow] = rowMap
    }

    for (let deltaColumn = 0; deltaColumn < placed.colSpan; deltaColumn++) {
      if (writes >= MAX_TABLE_GRID_WRITES)
        return undefined

      writes++
      const targetColumn = placed.colStart + deltaColumn
      if (!rowMap.has(targetColumn))
        rowMap.set(targetColumn, placed)
    }
  }

  return writes
}

function findSectionEnd(rows: readonly TableRowModel[], startIndex: number): number {
  const section = rows[startIndex].section
  let end = startIndex + 1
  while (end < rows.length && rows[end].section === section)
    end++
  return end
}

function nextFreeColumn(rowMap: Map<number, PlacedCell>, startColumn: number): number {
  let column = startColumn
  while (rowMap.has(column))
    column++
  return column
}

function buildTableGrid(
  table: TableModel,
  targetRowIndex: number,
  targetCellIndex: number,
): { grid: Array<Map<number, PlacedCell>>, targetPlaced: PlacedCell | undefined } | undefined {
  const grid: Array<Map<number, PlacedCell>> = []
  let targetPlaced: PlacedCell | undefined
  let totalWrites = 0
  let sectionEnd = 0

  for (const [rowIndex, row] of table.rows.entries()) {
    grid[rowIndex] ??= new Map()
    const currentRow = grid[rowIndex]
    let column = 0

    if (rowIndex >= sectionEnd)
      sectionEnd = findSectionEnd(table.rows, rowIndex)

    for (const [cellIndex, cell] of row.cells.entries()) {
      column = nextFreeColumn(currentRow, column)

      const colSpan = Math.min(MAX_TABLE_COLSPAN, Math.max(1, Math.floor(cell.colspan || 1)))
      const rowSpan = Math.min(sectionEnd - rowIndex, Math.max(1, Math.floor(cell.rowspan || 1)))
      const placed: PlacedCell = {
        cell,
        rowIndex,
        colStart: column,
        colSpan,
      }

      if (rowIndex === targetRowIndex && cellIndex === targetCellIndex)
        targetPlaced = placed

      const nextWrites = placeCellInGrid(grid, placed, rowSpan, totalWrites)
      if (nextWrites === undefined)
        return undefined

      totalWrites = nextWrites
      column += colSpan
    }
  }

  return { grid, targetPlaced }
}

function getHeaderRowIndices(table: TableModel): number[] {
  const explicitIndices: number[] = []
  for (const [rowIndex, row] of table.rows.entries()) {
    if (row.section === 'thead')
      explicitIndices.push(rowIndex)
  }

  if (explicitIndices.length > 0)
    return explicitIndices

  const firstRow = table.rows[0]
  if (
    firstRow
    && firstRow.cells.length > 0
    && firstRow.cells.every(cell => cell.isHeader && !cell.hasEligibleImage)
  ) {
    return [0]
  }

  return []
}

function collectColumnHeaders(
  grid: Array<Map<number, PlacedCell>>,
  headerRowIndices: readonly number[],
  targetRowIndex: number,
  targetPlaced: PlacedCell,
): string[] {
  const colHeaders: string[] = []
  const colEnd = targetPlaced.colStart + targetPlaced.colSpan

  for (const headerRowIndex of headerRowIndices) {
    if (headerRowIndex === targetRowIndex)
      continue

    const rowMap = grid[headerRowIndex]
    if (!rowMap)
      continue

    const visitedInRow = new Set<PlacedCell>()
    for (let column = targetPlaced.colStart; column < colEnd; column++) {
      const headerPlaced = rowMap.get(column)
      if (!headerPlaced || visitedInRow.has(headerPlaced) || headerPlaced.cell.hasEligibleImage)
        continue

      visitedInRow.add(headerPlaced)
      const text = cleanHeadingText(headerPlaced.cell.text)
      if (text)
        colHeaders.push(text)
    }
  }

  return dedupeTitleSegments(colHeaders)
}

function findRowLabel(
  rowMap: Map<number, PlacedCell> | undefined,
  targetColStart: number,
): string | undefined {
  if (!rowMap)
    return undefined

  const visitedRowCells = new Set<PlacedCell>()
  for (let column = 0; column < targetColStart; column++) {
    const candidate = rowMap.get(column)
    if (!candidate || visitedRowCells.has(candidate) || candidate.cell.hasEligibleImage)
      continue

    visitedRowCells.add(candidate)
    const text = cleanHeadingText(candidate.cell.text)
    if (text)
      return text
  }

  return undefined
}

export function resolveTableCellLabels(
  table: TableModel,
  targetRowIndex: number,
  targetCellIndex: number,
): TableCellLabels {
  const built = buildTableGrid(table, targetRowIndex, targetCellIndex)
  if (!built?.targetPlaced)
    return { rowLabel: undefined, colHeaders: [], cellText: undefined }

  const { grid, targetPlaced } = built
  const headerRowIndices = getHeaderRowIndices(table)
  const colHeaders = collectColumnHeaders(grid, headerRowIndices, targetRowIndex, targetPlaced)
  const rowLabel = findRowLabel(grid[targetRowIndex], targetPlaced.colStart)
  const cellText = nonEmpty(cleanHeadingText(targetPlaced.cell.text))

  return { rowLabel, colHeaders, cellText }
}

function buildLightboxTitleSegments(context: ImageTitleContext): string[] {
  const headingAndSummary = context.summaryBeforeHeading
    ? [context.summary, context.heading]
    : [context.heading, context.summary]

  const rawStructural = [
    ...headingAndSummary,
    context.boldLead,
    context.figcaption,
    context.rowLabel,
    ...(context.colHeaders ?? []),
    context.cellText,
  ]

  const dedupedStructural = dedupeTitleSegments(
    rawStructural.map(part => (part
      ? cleanHeadingText(part)
      : undefined)),
  )

  const cleanedAlt = context.alt
    ? normalizeWhitespace(context.alt)
    : ''

  if (dedupedStructural.length > 0) {
    if (cleanedAlt && !isGenericAltText(cleanedAlt)) {
      const joinedLower = dedupedStructural.join(' ').toLowerCase()
      if (cleanedAlt.toLowerCase() !== joinedLower)
        return dedupeTitleSegments([...dedupedStructural, cleanedAlt])
    }

    return dedupedStructural
  }

  return cleanedAlt
    ? [cleanedAlt]
    : []
}

export function buildLightboxImageTitle(context: ImageTitleContext): string {
  return buildLightboxTitleSegments(context).join(TITLE_SEPARATOR)
}

function isElementHidden(element: Element): boolean {
  const closedDetails = element.closest('details:not([open])')
  if (closedDetails && !element.closest('summary'))
    return true

  let current: Element | null = element
  while (current) {
    if (current.hasAttribute('hidden'))
      return true

    if (typeof globalThis.getComputedStyle === 'function' && current instanceof HTMLElement) {
      const style = globalThis.getComputedStyle(current)
      if (style.display === 'none' || style.visibility === 'hidden')
        return true
    }

    if (current.matches(MARKDOWN_BODY_SELECTOR))
      break

    current = current.parentElement
  }

  return false
}

export function isEligibleLightboxImage(
  image: HTMLImageElement,
  container: Element,
): boolean {
  if (!container.contains(image) || image.closest(`.${LIGHTBOX_CLASS}`))
    return false

  const anchor = image.closest<HTMLAnchorElement>('a[href]')
  const rect = image.getBoundingClientRect()

  return isEligibleLightboxImageInfo({
    src: image.getAttribute('src') ?? image.src,
    currentSrc: nonEmpty(image.currentSrc) ?? image.src,
    canonicalSrc: image.getAttribute('data-canonical-src') ?? undefined,
    anchorHref: anchor?.getAttribute('href') ?? undefined,
    classNames: [...image.classList],
    inMarkdownBody: true,
    inEmojiElement: image.closest('g-emoji') !== null,
    inInteractiveControl: image.closest('button, summary') !== null,
    isHidden: isElementHidden(image),
    naturalWidth: image.naturalWidth,
    naturalHeight: image.naturalHeight,
    renderedWidth: rect.width,
    renderedHeight: rect.height,
    baseUrl: typeof globalThis.location === 'object'
      ? globalThis.location.origin
      : 'https://github.com',
  })
}

function getHeadingTextFromBlock(block: Element): string | undefined {
  if (/^H[1-6]$/.test(block.tagName))
    return nonEmpty(block.textContent)

  if (block.classList.contains('markdown-heading'))
    return nonEmpty(block.querySelector(HEADING_SELECTOR)?.textContent)

  return undefined
}

function getBoldLeadTextFromParagraph(paragraph: Element): string | undefined {
  if (paragraph.tagName !== 'P' || paragraph.querySelector('img'))
    return undefined

  const fullText = normalizeWhitespace(paragraph.textContent ?? '')
  if (!fullText || fullText.length > 120)
    return undefined

  const boldNodes = [
    ...paragraph.querySelectorAll('strong, b'),
  ]
  if (boldNodes.length === 0)
    return undefined

  const boldText = normalizeWhitespace(
    boldNodes.map(node => node.textContent ?? '').join(' '),
  )
  return boldText === fullText
    ? fullText
    : undefined
}

function findInlineBoldLead(image: HTMLImageElement): string | undefined {
  const paragraph = image.closest('p')
  if (!paragraph)
    return undefined

  const strong = paragraph.querySelector('strong, b')
  if (!strong)
    return undefined

  const position = strong.compareDocumentPosition(image)
  if ((position & Node.DOCUMENT_POSITION_FOLLOWING) === 0)
    return undefined

  const text = normalizeWhitespace(strong.textContent ?? '')
  return text && text.length <= 100
    ? text
    : undefined
}

function findPrecedingHeadingAndLead(
  anchorElement: Element,
  stopBoundary: Element,
): {
  heading: string | undefined
  headingElement: Element | undefined
  boldLead: string | undefined
} {
  let heading: string | undefined
  let headingElement: Element | undefined
  let boldLead: string | undefined
  let current: Element | null = anchorElement
  let checkedImmediateSibling = false

  while (current && current !== stopBoundary) {
    let sibling = current.previousElementSibling
    while (sibling) {
      if (sibling.tagName === 'HR')
        return { heading, headingElement, boldLead }

      const headingText = getHeadingTextFromBlock(sibling)
      if (headingText) {
        heading = headingText
        headingElement = sibling
        return { heading, headingElement, boldLead }
      }

      if (!checkedImmediateSibling) {
        boldLead = getBoldLeadTextFromParagraph(sibling)
        checkedImmediateSibling = true
      }

      sibling = sibling.previousElementSibling
    }

    current = current.parentElement
  }

  return { heading, headingElement, boldLead }
}

function buildTableModelFromDom(
  table: HTMLTableElement,
  targetCell: HTMLTableCellElement,
  markdownBody: Element,
): { model: TableModel, targetRowIndex: number, targetCellIndex: number } {
  const rows: TableRowModel[] = []
  let targetRowIndex = -1
  let targetCellIndex = -1

  for (const tableRow of table.rows) {
    const parentTag = tableRow.parentElement?.tagName.toLowerCase()
    let section: TableRowModel['section'] = 'tbody'
    if (parentTag === 'thead')
      section = 'thead'
    else if (parentTag === 'tfoot')
      section = 'tfoot'

    const cells: TableCellModel[] = []
    const domCells = [...tableRow.cells]
    for (const [cellIndex, cell] of domCells.entries()) {
      if (cell === targetCell) {
        targetRowIndex = rows.length
        targetCellIndex = cellIndex
      }

      const images = [
        ...cell.querySelectorAll<HTMLImageElement>('img'),
      ]
      const hasEligibleImage = images.some(image => isEligibleLightboxImage(image, markdownBody))
      cells.push({
        text: cell.textContent ?? '',
        isHeader: cell.tagName === 'TH',
        hasEligibleImage,
        colspan: cell.colSpan || 1,
        rowspan: cell.rowSpan || 1,
      })
    }

    rows.push({ section, cells })
  }

  return {
    model: { rows },
    targetRowIndex,
    targetCellIndex,
  }
}

function getContainedClosest<Selected extends Element>(
  selector: string,
  image: HTMLImageElement,
  markdownBody: Element,
): Selected | undefined {
  const match = image.closest<Selected>(selector)
  return match && markdownBody.contains(match)
    ? match
    : undefined
}

function resolveAnchorAndTableLabels(
  image: HTMLImageElement,
  markdownBody: Element,
  figure: Element | undefined,
): {
  anchor: Element
  inTable: boolean
  tableLabels: Partial<TableCellLabels>
} {
  const cell = getContainedClosest<HTMLTableCellElement>('td, th', image, markdownBody)
  const table = cell?.closest<HTMLTableElement>('table')
  if (cell && table && markdownBody.contains(table)) {
    const anchor = table.closest('markdown-accessiblity-table') ?? table
    const { model, targetRowIndex, targetCellIndex } = buildTableModelFromDom(table, cell, markdownBody)
    return {
      anchor,
      inTable: true,
      tableLabels: resolveTableCellLabels(model, targetRowIndex, targetCellIndex),
    }
  }

  const candidateBlock = image.closest(BLOCK_CONTAINER_SELECTOR)
  const nonTableAnchor = figure
    ?? (candidateBlock && candidateBlock !== markdownBody && markdownBody.contains(candidateBlock)
      ? candidateBlock
      : image)

  return {
    anchor: nonTableAnchor,
    inTable: false,
    tableLabels: {},
  }
}

function extractLightboxTitleSegments(
  image: HTMLImageElement,
  markdownBody: Element,
): string[] {
  const inDetails = getContainedClosest('details', image, markdownBody)
  const summaryText = inDetails
    ? nonEmpty(inDetails.querySelector(':scope > summary')?.textContent)
    : undefined

  const figure = getContainedClosest('figure', image, markdownBody)
  const figcaptionText = figure
    ? nonEmpty(figure.querySelector('figcaption')?.textContent)
    : undefined

  const { anchor, inTable, tableLabels } = resolveAnchorAndTableLabels(image, markdownBody, figure)
  const { heading, headingElement, boldLead } = findPrecedingHeadingAndLead(anchor, markdownBody)

  return buildLightboxTitleSegments({
    heading,
    summary: summaryText,
    summaryBeforeHeading: Boolean(inDetails && headingElement && inDetails.contains(headingElement)),
    boldLead: boldLead ?? (inTable
      ? undefined
      : findInlineBoldLead(image)),
    figcaption: figcaptionText,
    ...tableLabels,
    alt: image.alt,
  })
}

export function collectLightboxItems(container: Element): LightboxImageItem[] {
  const images = [
    ...container.querySelectorAll<HTMLImageElement>('img'),
  ]
  const items: LightboxImageItem[] = []

  for (const image of images) {
    if (!isEligibleLightboxImage(image, container))
      continue

    const source = (nonEmpty(image.currentSrc) ?? image.src).trim()
    if (!source)
      continue

    const anchor = image.closest<HTMLAnchorElement>('a[href]')
    const openUrl = nonEmpty(anchor?.href) ?? source
    const segments = extractLightboxTitleSegments(image, container)

    items.push({
      element: image,
      src: source,
      openUrl,
      title: segments.join(TITLE_SEPARATOR),
      segments,
      alt: image.alt.trim(),
    })
  }

  return items
}
