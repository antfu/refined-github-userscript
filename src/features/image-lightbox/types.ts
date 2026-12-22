export interface LightboxImageItem {
  element: HTMLImageElement
  src: string
  openUrl: string
  title: string
  segments: string[]
  alt: string
}

export interface ImageUrlCandidates {
  src?: string
  currentSrc?: string
  canonicalSrc?: string
}

export interface LightboxImageEligibilityInput {
  src: string
  currentSrc?: string
  canonicalSrc?: string
  anchorHref?: string
  classNames?: readonly string[]
  inMarkdownBody: boolean
  inEmojiElement?: boolean
  inInteractiveControl?: boolean
  isHidden?: boolean
  naturalWidth?: number
  naturalHeight?: number
  renderedWidth?: number
  renderedHeight?: number
  baseUrl?: string
}

export interface TableCellModel {
  text: string
  isHeader: boolean
  hasEligibleImage: boolean
  colspan: number
  rowspan: number
}

export interface TableRowModel {
  section: 'thead' | 'tbody' | 'tfoot'
  cells: TableCellModel[]
}

export interface TableModel {
  rows: TableRowModel[]
}

export interface TableCellLabels {
  rowLabel: string | undefined
  colHeaders: string[]
  cellText: string | undefined
}

export interface ImageTitleContext {
  heading?: string
  summary?: string
  summaryBeforeHeading?: boolean
  boldLead?: string
  figcaption?: string
  rowLabel?: string
  colHeaders?: readonly string[]
  cellText?: string
  alt?: string
}
