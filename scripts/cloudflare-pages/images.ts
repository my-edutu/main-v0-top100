import { mkdir } from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'
import { fieldStories } from '../../app/initiatives/project100/field-stories'

const photographs = [
  { key: 'award', file: 'IMG_0677.jpg', alt: 'An awardee holds a framed Africa Future Leaders award alongside three presenters.' },
  { key: 'workshop', file: 'IMG_0672.jpg', alt: 'Three attendees talk at an Africa Future Leaders gathering.' },
  { key: 'conversation', file: 'IMG_0676.jpg', alt: 'Two participants in conversation at a Top100 event.' },
  { key: 'magazine-2025', file: 'magazine-cover-2025.jpg', alt: 'Front cover of the 2025 Africa Future Leaders Magazine.' },
  { key: 'magazine-2024', file: 'top100-africa-future-leaders-2024-magazine-cover-w.jpg', alt: 'Front cover of the 2024 Africa Future Leaders Magazine.' },
  ...fieldStories.map(story => ({ key: story.photo, file: 'project100/outreach/' + story.photo + '.webp', alt: story.alt })),
]

export type SiteImage = { src: string; srcSet: string; width: number; height: number; alt: string }
export type SiteImages = Record<string, SiteImage>

export async function buildShareCard(root: string, siteDir: string) {
  const fontfile = path.join(root, 'node_modules/geist/dist/fonts/geist-sans/Geist-SemiBold.ttf')
  const lettering = (text: string, size: number) => sharp({ text: {
    text: '<span foreground="#19211c">' + text + '</span>', font: 'Geist SemiBold ' + size, fontfile, rgba: true,
  } }).png().toBuffer()
  const photograph = await sharp(path.join(root, 'public/IMG_0677.jpg')).resize(630, 462, { fit: 'cover' }).toBuffer()
  await sharp({ create: { width: 1200, height: 630, channels: 3, background: '#faf9f5' } }).composite([
    { input: await lettering('Top100', 36), left: 52, top: 48 },
    { input: await lettering('Africa', 87), left: 49, top: 171 },
    { input: await lettering('Future', 87), left: 49, top: 262 },
    { input: await lettering('Leaders', 87), left: 49, top: 353 },
    { input: await lettering('top100afl.com', 25), left: 53, top: 538 },
    { input: photograph, left: 525, top: 84 },
    { input: { create: { width: 1200, height: 12, channels: 3, background: '#ffba43' } }, left: 0, top: 618 },
  ]).png({ palette: true, colours: 256, effort: 9 }).toFile(path.join(siteDir, 'og-home.png'))
}

export async function buildImages(publicDir: string, siteDir: string): Promise<SiteImages> {
  const assets = path.join(siteDir, 'assets')
  await mkdir(assets, { recursive: true })
  const images: SiteImages = {}
  for (const { key, file, alt } of photographs) {
    const input = path.join(publicDir, file)
    const metadata = await sharp(input).metadata()
    const maxWidth = Math.min(metadata.autoOrient.width, key.startsWith('magazine-') ? 600 : 1080)
    const sizes = [...new Set([Math.min(480, maxWidth), maxWidth])]
    const variants = await Promise.all(sizes.map(async width => {
      const filename = key + '-' + width + '.webp'
      const info = await sharp(input).autoOrient().resize({ width }).webp({ quality: 74, effort: 5 }).toFile(path.join(assets, filename))
      return { src: '/assets/' + filename, width: info.width, height: info.height }
    }))
    images[key] = { ...variants[variants.length - 1], alt, srcSet: variants.map(v => v.src + ' ' + v.width + 'w').join(', ') }
  }
  // The left-hand Top100 monogram is independent of the cohort year on the wordmark.
  await sharp(path.join(publicDir, 'Top100 Africa Future leaders Logo .png'))
    .extract({ left: 0, top: 0, width: 420, height: 216 }).resize(140, 72, { fit: 'contain', background: '#ffffff' })
    .webp({ lossless: true }).toFile(path.join(assets, 'top100.webp'))
  return images
}
