import { readFileSync } from 'node:fs'
import { defineConfig } from 'tsdown'

interface PackageMetadata {
  version: string
  description: string
  license: string
}

function createUserscriptBanner(): string {
  const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as PackageMetadata

  return [
    '// ==UserScript==',
    '// @name         Refined GitHub Userscript',
    '// @namespace    https://github.com/antfu/refined-github-userscript',
    `// @version      ${pkg.version}`,
    `// @description  ${pkg.description}`,
    '// @author       Anthony Fu (https://github.com/antfu)',
    `// @license      ${pkg.license}`,
    '// @homepageURL  https://github.com/antfu/refined-github-userscript',
    '// @supportURL   https://github.com/antfu/refined-github-userscript/issues',
    '// @downloadURL  https://raw.githubusercontent.com/antfu/refined-github-userscript/main/index.user.js',
    '// @updateURL    https://raw.githubusercontent.com/antfu/refined-github-userscript/main/index.user.js',
    '// @match        https://github.com/*',
    '// @icon         https://www.google.com/s2/favicons?sz=64&domain=github.com',
    '// @grant        window.close',
    '// @grant        GM_getValue',
    '// @grant        GM_setValue',
    '// @grant        GM_registerMenuCommand',
    '// @grant        GM_unregisterMenuCommand',
    '// ==/UserScript==',
    '',
  ].join('\n')
}

export default defineConfig({
  entry: {
    'index.user': 'src/index.ts',
  },
  format: 'iife',
  target: 'es2022',
  outDir: '.',
  clean: false,
  dts: false,
  minify: false,
  sourcemap: false,
  outExtensions: undefined,
  outputOptions: {
    entryFileNames: '[name].js',
    banner: createUserscriptBanner(),
  },
})
