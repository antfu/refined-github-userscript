# Anthony's Refined GitHub Userscript

All-in-one modular GitHub userscript combining **Image Lightbox**, **Refined Notifications**, and **Last Read Indicator**.

<p>
  <a href="https://raw.githubusercontent.com/antfu/refined-github-userscript/main/index.user.js"><strong>Install Userscript (1-click)</strong></a>
  · Works with <a href="https://www.tampermonkey.net/">Tampermonkey</a> and <a href="https://violentmonkey.github.io/">Violentmonkey</a>
</p>

## Features

Every feature is enabled by default and can be toggled individually from your userscript manager menu (`Feature: ...`), along with its fine-grained options.

| Feature | Applies to | Description | Toggle |
| --- | --- | --- | --- |
| [**Image Lightbox**](#image-lightbox) | Pull Requests & Issues | Full-screen, keyboard-accessible image lightbox with per-comment gallery and smart breadcrumb titles | Enabled by default |
| [**Refined Notifications**](#refined-notifications) | `/notifications` & notification shelf | Single-tab dedupe, auto-refresh, cleaner list, auto-mark-done rules, Quick Done FAB (`Alt/Option + X`), and optional previews | Enabled by default |
| [**Last Read Indicator**](#last-read-indicator) | Issues, Pull Requests & Discussions | Tracks reading position and inserts a *"Last read until here"* divider with optional auto-scroll | Enabled by default |

### Image Lightbox

Click any image inside a Pull Request or Issue comment (`.markdown-body`) to inspect it in a full-screen, keyboard-accessible lightbox:

- **Per-comment gallery**: Cycle through images in the same comment with `←` / `→` or the prev/next buttons
- **Smart breadcrumb titles**: Automatically extracts context joined with ` · `, including the preceding heading (with trailing route/URL noise stripped), comparison table row labels and `<thead>` column headers (including `colspan`/`rowspan`), `<details><summary>`, `<figcaption>`, bold lead paragraphs, and descriptive `alt` text
- **Accessible & non-intrusive**: `role="dialog"`, `aria-modal="true"`, `Tab`/`Shift+Tab` focus trap, `Esc` to close with focus restore, click-to-zoom, scroll lock, "Open in new tab", adaptive light/dark theme, and `cursor: zoom-in` on eligible images
- **Non-hijack guards**: Ignores modifier/middle-clicks, linked non-image anchors (badges, doc links), emojis, avatars, and tiny icons

### Refined Notifications

Merged from [`antfu/refined-github-notifications`](https://github.com/antfu/refined-github-notifications). Enhances the GitHub Notifications workflow to make it faster and less noisy:

- **Single notification tab**: Deduplicates open `/notifications` tabs automatically via `BroadcastChannel`
- **Auto-refresh**: Refreshes when returning to the tab (`visibilitychange`) or when new notifications arrive
- **Cleaner list**: Removes bot avatars, strips `+N` counters and `#123` issue numbers, colorizes notification types (`mention`, `author`, `commented`, `review requested`, `ci activity`, etc.), hides empty inbox artwork, and opens items in dedicated target tabs
- **Auto mark done** (Inbox view only, skipping starred items):
  - Closed/merged issues & PRs that you already read or never participated in
  - Renovate / Dependabot dependency update PRs
  - New commits pushed to PRs (`/pull/<id>/files/`)
  - Cancelled CI workflow runs
  - Stale `review requested` / `ci activity` notifications older than 2 days
- **Quick Done FAB & Shortcut**: Replaces the top notification shelf with a floating Done button, adds *"Mark done and close after comment"* and *"Mark done and close after merge"* checkboxes, and binds `Alt/Option + X` to mark done and close the tab (guarded while Image Lightbox is open)
- **Optional previews**: Enable *Reactions Preview* or *Detail Preview* (hovercard) from the menu. Set a personal access token in `localStorage` to avoid API rate limits:
  ```js
  localStorage.setItem('github_token', 'your-token')
  ```

### Last Read Indicator

Merged from [`antfu/refined-github-last-read`](https://github.com/antfu/refined-github-last-read). Tracks your reading position across Issues, Pull Requests, and Discussions:

- Records the latest timeline item on each visit
- Inserts a **"Last read until here"** divider with a `<relative-time>` badge on subsequent visits
- Optional smooth auto-scroll to your last read position (`last-read-auto-scroll`)

## Migrating from Standalone Userscripts

All legacy option keys and browser storage keys from [`antfu/refined-github-notifications`](https://github.com/antfu/refined-github-notifications) and [`antfu/refined-github-last-read`](https://github.com/antfu/refined-github-last-read) are preserved:

- **Options**: `rgn_*` and `last-read-auto-scroll`
- **Storage**: `refined-github-notifications`, `refined-github-notifications:details-cache`, `github_token`, `refined-github-last-read:<pathname>`, and `refined-github-last-read:session-id`

Your existing preferences and read history carry over automatically. Simply disable or uninstall the older standalone scripts after installing this userscript.

## Development

```bash
pnpm install
pnpm run dev      # Watch and rebuild index.user.js
pnpm run build    # Bundle src/index.ts -> index.user.js
pnpm run test     # Run Vitest unit & DOM tests
pnpm run lint     # Run ESLint (@antfu/eslint-config)
pnpm run typecheck
pnpm run ci       # Run lint, typecheck, knip, test, and build
```

### Adding a New Feature

Features are registered via `defineFeature` in `src/core/feature.ts`:

```ts
import { defineFeature } from '../../core/feature'

export const myFeature = defineFeature({
  id: 'my-feature',
  name: 'My Feature',
  description: 'What the feature does.',
  optionKey: 'rgu_feature_my_feature',
  match: url => url.pathname.startsWith('/'),
  setup({ url }) {
    // Attach listeners / inject styles / enhance DOM
    return () => {
      // Clean up listeners / styles / DOM nodes on SPA navigation
    }
  },
})
```

Register your feature in `src/index.ts` and run `pnpm run build` to regenerate `index.user.js`.

## Sponsors

<p align="center">
  <a href="https://cdn.jsdelivr.net/gh/antfu/static/sponsors.svg">
    <img src="https://cdn.jsdelivr.net/gh/antfu/static/sponsors.svg" alt="Sponsors" />
  </a>
</p>

## License

[MIT](./LICENSE) License © 2022-PRESENT [Anthony Fu](https://github.com/antfu)
