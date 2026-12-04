import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFile, mkdir, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildImages, buildShareCard } from './images'
import { renderPage } from './layout'
import { appOrigin, pages } from './pages'

const source = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(source, '../..')
const delivery = path.join(root, 'output/cloudflare-pages')

async function build() {
  const configured = new URL(process.env.TOP100_PAGES_ORIGIN?.trim() || appOrigin)
  if (configured.protocol !== 'https:' || configured.href !== configured.origin + '/') {
    throw new Error('TOP100_PAGES_ORIGIN must be an HTTPS origin without credentials, a path, query or fragment.')
  }
  const origin = configured.origin
  await mkdir(delivery, { recursive: true })
  const temporary = await mkdtemp(path.join(delivery, '.build-'))
  try {
    const site = path.join(temporary, 'site')
    const assets = path.join(site, 'assets/immutable')
    await mkdir(assets, { recursive: true })
    const images = await buildImages(path.join(root, 'public'), site)
    await buildShareCard(root, site)
    const css = await readFile(path.join(source, 'site.css'))
    const cssName = 'site-' + createHash('sha256').update(css).digest('hex').slice(0, 12) + '.css'
    const cssPath = '/assets/immutable/' + cssName
    await writeFile(path.join(assets, cssName), css)
    for (const name of ['_worker.js', '_headers', '_redirects']) {
      await copyFile(path.join(source, name), path.join(site, name))
    }
    await copyFile(path.join(root, 'public/favicon-32x32.png'), path.join(site, 'favicon-32x32.png'))
    for (const page of pages) {
      const filename = page.path === '/' ? 'index.html' : page.path.slice(1) + '.html'
      const target = path.join(site, filename)
      await mkdir(path.dirname(target), { recursive: true })
      await writeFile(target, renderPage(page, images, origin, cssPath, process.env.GOOGLE_SITE_VERIFICATION?.trim()))
    }
    await writeFile(path.join(site, '404.html'), renderPage(null, images, origin, cssPath))
    await writeFile(path.join(site, 'robots.txt'), 'User-agent: *\nAllow: /\n\nSitemap: ' + origin + '/sitemap.xml\n')
    const locations = pages.map(page => '  <url><loc>' + new URL(page.path, origin).href + '</loc></url>')
    await writeFile(path.join(site, 'sitemap.xml'), [
      '<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">', ...locations, '</urlset>', '',
    ].join('\n'))
    const archive = 'top100-africa-future-leaders.zip'
    execFileSync('zip', ['-X', '-q', '-r', path.join(temporary, archive), '.'], { cwd: site })
    await rename(path.join(temporary, archive), path.join(delivery, archive))
    console.log('Built ' + pages.length + ' public pages in ' + path.join(delivery, archive))
  } finally {
    await rm(temporary, { recursive: true, force: true })
  }
}

build().catch(error => { console.error(error); process.exitCode = 1 })
