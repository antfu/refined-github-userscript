import type { TableModel } from './types'
import { describe, expect, it } from 'vitest'
import {
  buildLightboxImageTitle,
  cleanHeadingText,
  collectLightboxItems,
  isEligibleLightboxImageInfo,
  isGenericAltText,
  isImageAnchorHref,
  resolveTableCellLabels,
} from './helpers'

describe('isImageAnchorHref', () => {
  const imageUrls = {
    src: 'https://private-user-images.githubusercontent.com/123/shot.png?jwt=abc',
    currentSrc: 'https://private-user-images.githubusercontent.com/123/shot.png?jwt=abc',
    canonicalSrc: 'https://cdn.example.com/custom-image-endpoint',
  }

  it('allows GitHub attachments, image hosts, and direct image URLs', () => {
    expect(isImageAnchorHref('https://github.com/user-attachments/assets/a1b2c3d4-e5f6', imageUrls)).toBe(true)
    expect(isImageAnchorHref('https://github.com/antfu/refined-github-userscript/assets/12345/a1b2c3d4', imageUrls)).toBe(true)
    expect(isImageAnchorHref('https://user-images.githubusercontent.com/123/456.png', imageUrls)).toBe(true)
    expect(isImageAnchorHref('https://camo.githubusercontent.com/abc123/def456', imageUrls)).toBe(true)
    expect(isImageAnchorHref('https://github.com/antfu/refined-github-userscript/blob/main/media/demo.png', imageUrls)).toBe(true)
    expect(isImageAnchorHref('https://example.com/media/photo.webp', imageUrls)).toBe(true)
    expect(isImageAnchorHref('https://cdn.example.com/custom-image-endpoint', imageUrls)).toBe(true)
    expect(isImageAnchorHref('data:image/png;base64,AAAA', imageUrls)).toBe(true)
    expect(isImageAnchorHref('#', imageUrls)).toBe(true)
  })

  it('rejects non-image web links', () => {
    expect(isImageAnchorHref('https://github.com/antfu/refined-github-userscript/actions/runs/1', imageUrls)).toBe(false)
    expect(isImageAnchorHref('https://preview.example.com/settings/appearance', imageUrls)).toBe(false)
    expect(isImageAnchorHref('https://github.com/antfu/refined-github-userscript/blob/main/README.md', imageUrls)).toBe(false)
    expect(isImageAnchorHref('mailto:user@example.com', imageUrls)).toBe(false)
  })
})

describe('isEligibleLightboxImageInfo', () => {
  const base = {
    src: 'https://github.com/user-attachments/assets/abc-123',
    anchorHref: 'https://github.com/user-attachments/assets/abc-123',
    inMarkdownBody: true,
    renderedWidth: 640,
    renderedHeight: 400,
  }

  it('accepts eligible markdown images', () => {
    expect(isEligibleLightboxImageInfo(base)).toBe(true)
    expect(isEligibleLightboxImageInfo({ ...base, anchorHref: undefined })).toBe(true)
    expect(isEligibleLightboxImageInfo({ ...base, renderedWidth: 720, renderedHeight: 24 })).toBe(true)
  })

  it('rejects non-target images', () => {
    expect(isEligibleLightboxImageInfo({ ...base, inMarkdownBody: false })).toBe(false)
    expect(isEligibleLightboxImageInfo({ ...base, anchorHref: 'https://github.com/antfu/repo/actions' })).toBe(false)
    expect(isEligibleLightboxImageInfo({
      ...base,
      classNames: ['emoji'],
    })).toBe(false)
    expect(isEligibleLightboxImageInfo({ ...base, inEmojiElement: true })).toBe(false)
    expect(isEligibleLightboxImageInfo({
      ...base,
      classNames: ['avatar-user'],
    })).toBe(false)
    expect(isEligibleLightboxImageInfo({
      ...base,
      src: 'https://avatars.githubusercontent.com/u/1?v=4',
      anchorHref: undefined,
    })).toBe(false)
    expect(isEligibleLightboxImageInfo({
      ...base,
      src: 'https://camo.githubusercontent.com/abc',
      canonicalSrc: 'https://img.shields.io/badge/build-passing-green',
      anchorHref: undefined,
    })).toBe(false)
    expect(isEligibleLightboxImageInfo({ ...base, renderedWidth: 16, renderedHeight: 16 })).toBe(false)
    expect(isEligibleLightboxImageInfo({ ...base, renderedWidth: 110, renderedHeight: 20 })).toBe(false)
    expect(isEligibleLightboxImageInfo({ ...base, isHidden: true })).toBe(false)
    expect(isEligibleLightboxImageInfo({ ...base, inInteractiveControl: true })).toBe(false)
  })
})

describe('cleanHeadingText', () => {
  it('strips trailing parenthetical route/URL/file noise', () => {
    expect(cleanHeadingText('Appearance Settings (/settings/appearance?tab=theme)')).toBe('Appearance Settings')
    expect(cleanHeadingText('Notification Preferences ( /settings/notifications?filter=all )')).toBe('Notification Preferences')
    expect(cleanHeadingText('Preview Page (https://example.com/preview?step=2)')).toBe('Preview Page')
    expect(cleanHeadingText('Dialog Component (src/features/image-lightbox/lightbox.ts)')).toBe('Dialog Component')
    expect(cleanHeadingText('Before:')).toBe('Before')
  })

  it('preserves meaningful parentheticals and standalone paths', () => {
    expect(cleanHeadingText('Dashboard (Desktop)')).toBe('Dashboard (Desktop)')
    expect(cleanHeadingText('Navigation Bar (v2)')).toBe('Navigation Bar (v2)')
    expect(cleanHeadingText('(/settings/appearance)')).toBe('(/settings/appearance)')
  })

  it('handles pathological input in linear time', () => {
    const repeatedQueries = `Heading (${'?'.repeat(10_000)})`
    expect(cleanHeadingText(repeatedQueries)).toBe(repeatedQueries)
  })
})

describe('isGenericAltText', () => {
  it('detects generic screenshot names', () => {
    expect(isGenericAltText('')).toBe(true)
    expect(isGenericAltText('Image')).toBe(true)
    expect(isGenericAltText('image.png')).toBe(true)
    expect(isGenericAltText('Screenshot 7')).toBe(true)
    expect(isGenericAltText('Screenshot 2026-12-22 at 10.15.32 AM')).toBe(true)
    expect(isGenericAltText('CleanShot 2026-12-13 at 3 32 26 PM@2x')).toBe(true)
    expect(isGenericAltText('IMG_4821')).toBe(true)
    expect(isGenericAltText('a1b2c3d4-e5f6-7890-abcd-ef1234567890.png')).toBe(true)
  })

  it('preserves descriptive alt text', () => {
    expect(isGenericAltText('Settings dialog in dark theme')).toBe(false)
    expect(isGenericAltText('Extended repository navigation with the fix')).toBe(false)
  })
})

describe('resolveTableCellLabels', () => {
  it('extracts row label and column header for a comparison table', () => {
    const table: TableModel = {
      rows: [
        {
          section: 'thead',
          cells: [
            {
              text: 'Theme',
              isHeader: true,
              hasEligibleImage: false,
              colspan: 1,
              rowspan: 1,
            },
            {
              text: 'Before',
              isHeader: true,
              hasEligibleImage: false,
              colspan: 1,
              rowspan: 1,
            },
            {
              text: 'After',
              isHeader: true,
              hasEligibleImage: false,
              colspan: 1,
              rowspan: 1,
            },
          ],
        },
        {
          section: 'tbody',
          cells: [
            {
              text: 'Light',
              isHeader: false,
              hasEligibleImage: false,
              colspan: 1,
              rowspan: 1,
            },
            {
              text: '',
              isHeader: false,
              hasEligibleImage: true,
              colspan: 1,
              rowspan: 1,
            },
            {
              text: '',
              isHeader: false,
              hasEligibleImage: true,
              colspan: 1,
              rowspan: 1,
            },
          ],
        },
        {
          section: 'tbody',
          cells: [
            {
              text: 'Dark',
              isHeader: false,
              hasEligibleImage: false,
              colspan: 1,
              rowspan: 1,
            },
            {
              text: '',
              isHeader: false,
              hasEligibleImage: true,
              colspan: 1,
              rowspan: 1,
            },
            {
              text: '',
              isHeader: false,
              hasEligibleImage: true,
              colspan: 1,
              rowspan: 1,
            },
          ],
        },
      ],
    }

    const heading = 'Appearance Settings (/settings/appearance)'
    expect(buildLightboxImageTitle({
      heading,
      ...resolveTableCellLabels(table, 1, 1),
      alt: 'Image',
    })).toBe('Appearance Settings · Light · Before')
    expect(buildLightboxImageTitle({
      heading,
      ...resolveTableCellLabels(table, 1, 2),
      alt: 'Image',
    })).toBe('Appearance Settings · Light · After')
    expect(buildLightboxImageTitle({
      heading,
      ...resolveTableCellLabels(table, 2, 1),
      alt: 'Screenshot 2026-12-22 at 10.00.00',
    })).toBe('Appearance Settings · Dark · Before')
    expect(buildLightboxImageTitle({
      heading,
      ...resolveTableCellLabels(table, 2, 2),
      alt: 'Image',
    })).toBe('Appearance Settings · Dark · After')
  })

  it('handles colspan grouped headers and rowspan row labels', () => {
    const table: TableModel = {
      rows: [
        {
          section: 'thead',
          cells: [
            {
              text: 'Theme',
              isHeader: true,
              hasEligibleImage: false,
              colspan: 1,
              rowspan: 2,
            },
            {
              text: 'Desktop',
              isHeader: true,
              hasEligibleImage: false,
              colspan: 2,
              rowspan: 1,
            },
          ],
        },
        {
          section: 'thead',
          cells: [
            {
              text: 'Before',
              isHeader: true,
              hasEligibleImage: false,
              colspan: 1,
              rowspan: 1,
            },
            {
              text: 'After',
              isHeader: true,
              hasEligibleImage: false,
              colspan: 1,
              rowspan: 1,
            },
          ],
        },
        {
          section: 'tbody',
          cells: [
            {
              text: 'Dark',
              isHeader: false,
              hasEligibleImage: false,
              colspan: 1,
              rowspan: 2,
            },
            {
              text: '',
              isHeader: false,
              hasEligibleImage: true,
              colspan: 1,
              rowspan: 1,
            },
            {
              text: '',
              isHeader: false,
              hasEligibleImage: true,
              colspan: 1,
              rowspan: 1,
            },
          ],
        },
        {
          section: 'tbody',
          cells: [
            {
              text: 'Collapsed',
              isHeader: false,
              hasEligibleImage: true,
              colspan: 1,
              rowspan: 1,
            },
            {
              text: '',
              isHeader: false,
              hasEligibleImage: true,
              colspan: 1,
              rowspan: 1,
            },
          ],
        },
      ],
    }

    const result = resolveTableCellLabels(table, 3, 0)
    expect(result).toEqual({
      rowLabel: 'Dark',
      colHeaders: ['Desktop', 'Before'],
      cellText: 'Collapsed',
    })
    expect(buildLightboxImageTitle({ heading: 'Sidebar', ...result })).toBe('Sidebar · Dark · Desktop · Before · Collapsed')
  })

  it('handles extreme table spans in bounded time', () => {
    const extremeTable: TableModel = {
      rows: [
        {
          section: 'thead',
          cells: [
            {
              text: 'Theme',
              isHeader: true,
              hasEligibleImage: false,
              colspan: 1,
              rowspan: 1,
            },
            {
              text: 'Before',
              isHeader: true,
              hasEligibleImage: false,
              colspan: 1000,
              rowspan: 65_534,
            },
          ],
        },
        {
          section: 'tbody',
          cells: [
            {
              text: 'Light',
              isHeader: false,
              hasEligibleImage: false,
              colspan: 1,
              rowspan: 65_534,
            },
            {
              text: '',
              isHeader: false,
              hasEligibleImage: true,
              colspan: 1000,
              rowspan: 65_534,
            },
          ],
        },
      ],
    }

    const result = resolveTableCellLabels(extremeTable, 1, 1)
    expect(result.rowLabel).toBe('Light')
    expect(result.colHeaders).toEqual(['Before'])
  })
})

describe('buildLightboxImageTitle', () => {
  it('combines non-table context, deduplicates segments, and falls back to alt text', () => {
    expect(buildLightboxImageTitle({
      heading: 'Error States',
      boldLead: 'Empty List:',
      alt: 'Image',
    })).toBe('Error States · Empty List')

    expect(buildLightboxImageTitle({
      heading: 'Mobile Layout',
      summary: 'Expanded Screenshots',
      figcaption: 'Settings footer',
      alt: 'Screenshot 2026-12-22 at 11.12.00',
    })).toBe('Mobile Layout · Expanded Screenshots · Settings footer')

    expect(buildLightboxImageTitle({
      heading: 'Appearance Settings (/settings/appearance)',
      summary: 'Visual Diffs',
      summaryBeforeHeading: true,
    })).toBe('Visual Diffs · Appearance Settings')

    expect(buildLightboxImageTitle({
      heading: 'Visual Updates',
      alt: 'Updated navigation bar',
    })).toBe('Visual Updates · Updated navigation bar')

    expect(buildLightboxImageTitle({ alt: 'Screenshot 2026-12-22 at 10.15.32 AM' })).toBe('Screenshot 2026-12-22 at 10.15.32 AM')
    expect(buildLightboxImageTitle({ alt: '' })).toBe('')
  })
})

describe('collectLightboxItems', () => {
  it('collects eligible images from a markdown table and skips non-targets', () => {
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
              <td><a href="https://github.com/user-attachments/assets/a1"><img src="https://github.com/user-attachments/assets/a1" alt="Image"></a></td>
              <td><a href="https://github.com/user-attachments/assets/a2"><img src="https://github.com/user-attachments/assets/a2" alt="Image"></a></td>
            </tr>
            <tr>
              <td>Dark</td>
              <td><a href="https://github.com/user-attachments/assets/a3"><img src="https://github.com/user-attachments/assets/a3" alt="Image"></a></td>
              <td><a href="https://github.com/user-attachments/assets/a4"><img src="https://github.com/user-attachments/assets/a4" alt="Image"></a></td>
            </tr>
          </tbody>
        </table>
        <p><a href="https://example.com/docs"><img src="https://github.com/user-attachments/assets/docs-preview" alt="Docs"></a></p>
        <p><g-emoji><img class="emoji" src="https://github.githubassets.com/images/icons/emoji/sparkles.png" alt=":sparkles:"></g-emoji></p>
      </div>
    `

    const container = document.querySelector('.markdown-body')!
    const items = collectLightboxItems(container)
    expect(items.length).toBe(4)
    expect(items.map(item => item.title)).toEqual([
      'Appearance Settings · Light · Before',
      'Appearance Settings · Light · After',
      'Appearance Settings · Dark · Before',
      'Appearance Settings · Dark · After',
    ])
  })
})
