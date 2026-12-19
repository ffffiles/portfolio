import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import type { Plugin } from 'vite'
import {
  EXPERIMENT_PATHS, HOME_META, NOT_FOUND_META, SITE_URL, VALORANT_HUD_META, type PageMeta,
} from '../src/data/pageMeta'

const SLOT = /<!-- page-meta -->[\s\S]*?<!-- \/page-meta -->/

const escapeHtml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

function metaTags({ path, title, description, image }: PageMeta): string[] {
  const t = escapeHtml(title)
  const d = escapeHtml(description)
  const head = [`<title>${t}</title>`, `<meta name="description" content="${d}" />`]
  if (path === null) return [...head, '<meta name="robots" content="noindex" />']
  return [
    ...head,
    `<link rel="canonical" href="${SITE_URL}${path}" />`,
    '<meta property="og:type" content="website" />',
    '<meta property="og:site_name" content="Carl Filer" />',
    `<meta property="og:url" content="${SITE_URL}${path}" />`,
    `<meta property="og:title" content="${t}" />`,
    `<meta property="og:description" content="${d}" />`,
    `<meta property="og:image" content="${SITE_URL}${image}" />`,
    '<meta property="og:image:width" content="1200" />',
    '<meta property="og:image:height" content="630" />',
    '<meta name="twitter:card" content="summary_large_image" />',
  ]
}

/** Fills the page-meta slot in the HTML shell with one page's tags. */
function withMeta(html: string, meta: PageMeta): string {
  if (!SLOT.test(html)) throw new Error('index.html is missing its <!-- page-meta --> slot')
  const tags = ['<!-- page-meta -->', ...metaTags(meta), '<!-- /page-meta -->'].join('\n    ')
  return html.replace(SLOT, () => tags)
}

function sitemap(): string {
  const paths = [HOME_META.path, VALORANT_HUD_META.path, ...EXPERIMENT_PATHS]
  const urls = paths.map((path) => `  <url><loc>${SITE_URL}${path}</loc></url>`)
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls,
    '</urlset>',
    '',
  ].join('\n')
}

/**
 * GitHub Pages only serves files that exist, so each route gets a real HTML file with its own
 * title, description and sharing image. 404.html is what it serves for every other address.
 */
export default function staticPages(): Plugin {
  return {
    name: 'static-pages',
    transformIndexHtml: { order: 'pre', handler: (html) => withMeta(html, HOME_META) },
    async writeBundle({ dir }) {
      if (!dir) throw new Error('static-pages needs an output folder')
      const shell = await readFile(join(dir, 'index.html'), 'utf8')
      const files: Record<string, string> = {
        [`${VALORANT_HUD_META.path}.html`]: withMeta(shell, VALORANT_HUD_META),
        '404.html': withMeta(shell, NOT_FOUND_META),
        'sitemap.xml': sitemap(),
        'robots.txt': `User-agent: *\nAllow: /\n\nSitemap: ${SITE_URL}/sitemap.xml\n`,
      }
      await Promise.all(Object.entries(files).map(async ([name, content]) => {
        const file = join(dir, name)
        await mkdir(dirname(file), { recursive: true })
        await writeFile(file, content)
      }))
    },
  }
}
