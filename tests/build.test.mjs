// Checks the built site in dist/. Run `npm run build` first, then `npm test`.
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'

const ROOT = new URL('..', import.meta.url).pathname
const DIST = join(ROOT, 'dist')
const SITE = 'https://carlfiler.com'
const CASE = 'case/valorant-esports-hud'
const MAX_CAROUSEL_BYTES = 3 * 1024 * 1024

const read = (path) => readFileSync(join(DIST, path), 'utf8')
const walk = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)])
const title = (html) => html.match(/<title>(.*?)<\/title>/)?.[1]
const meta = (html, key) =>
  html.match(new RegExp(`<meta (?:name|property)="${key}" content="([^"]*)"`))?.[1]
const canonical = (html) => html.match(/<link rel="canonical" href="([^"]*)"/)?.[1]

/** The file GitHub Pages serves for a path, or undefined when it would answer 404. */
const served = (path) =>
  [path, `${path}.html`, join(path, 'index.html')]
    .map((p) => join(DIST, p))
    .find((p) => existsSync(p) && statSync(p).isFile())

for (const [name, path, file] of [['home', '/', 'index.html'], ['case study', `/${CASE}`, `${CASE}.html`]]) {
  test(`${name} page has its own search and sharing info`, () => {
    const html = read(file)
    assert.ok(meta(html, 'description')?.length > 50)
    assert.equal(canonical(html), SITE + path)
    assert.equal(meta(html, 'og:title'), title(html))
    assert.equal(meta(html, 'twitter:card'), 'summary_large_image')
    const image = meta(html, 'og:image')
    assert.ok(image?.startsWith(SITE), 'sharing image must be an absolute URL')
    assert.ok(existsSync(join(DIST, image.slice(SITE.length))), `${image} is missing`)
  })
}

test('the case study and home page have different titles', () => {
  assert.notEqual(title(read(`${CASE}.html`)), title(read('index.html')))
})

test('unknown addresses get an app page that search engines skip', () => {
  const html = read('404.html')
  assert.match(html, /id="root"/)
  assert.match(html, /\/assets\/index-/)
  assert.equal(meta(html, 'robots'), 'noindex')
  assert.doesNotMatch(html, /spa-redirect/)
})

test('the sitemap lists every page and each one is really served', () => {
  const urls = [...read('sitemap.xml').matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1])
  assert.equal(urls.length, 6)
  for (const url of urls) assert.ok(served(url.slice(SITE.length)), `${url} would be a 404`)
  assert.match(read('robots.txt'), new RegExp(`Sitemap: ${SITE}/sitemap.xml`))
})

test('the page loads no third-party scripts', () => {
  assert.doesNotMatch(read('index.html'), /<script[^>]+src="https?:/)
})

test('only fonts the site uses are requested', () => {
  const families = [...read('index.html').matchAll(/family=([^:&"]+)/g)].map((m) => m[1]).sort()
  assert.deepEqual(families, ['Inter'])
  const code = walk(join(DIST, 'assets')).map((f) => readFileSync(f, 'utf8')).join('')
  assert.doesNotMatch(code, /Noto Serif|font-noto/)
})

test('no icon font is left behind', () => {
  const code = walk(join(DIST, 'assets')).map((f) => readFileSync(f, 'utf8')).join('')
  assert.doesNotMatch(code, /material-icons/)
})

test('every image, video and font is used somewhere', () => {
  const text = [...walk(join(ROOT, 'src')), ...walk(DIST)]
    .filter((f) => /\.(tsx?|css|js|html)$/.test(f))
    .map((f) => readFileSync(f, 'utf8')).join('\n')
  const unused = ['images', 'videos', 'fonts']
    .flatMap((d) => readdirSync(join(DIST, d)))
    .filter((name) => !name.startsWith('.') && !text.includes(name))
  assert.deepEqual(unused, [])
})

test('carousel paintings exist and stay light', () => {
  const srcs = [...read('carousel/paintings.js').matchAll(/src: '([^']+)'/g)].map((m) => m[1])
  assert.equal(srcs.length, 10)
  const total = srcs.reduce((sum, s) => sum + statSync(join(DIST, 'carousel', s)).size, 0)
  assert.ok(total < MAX_CAROUSEL_BYTES, `paintings total ${(total / 1048576).toFixed(1)} MB`)
})
