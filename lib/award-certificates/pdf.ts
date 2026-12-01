import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'
import sharp from 'sharp'

const template = path.join(process.cwd(), 'private/award-certificates/top100-2026.pdf')
const fontfile = path.join(process.cwd(), 'node_modules/geist/dist/fonts/geist-sans/Geist-Variable.ttf')

export async function renderAwardCertificate(name: string, preview = false) {
  const pdf = await PDFDocument.load(await readFile(template))
  const [page] = pdf.getPages()
  const escapedName = name.replace(/\s+/gu, ' ').trim()
    .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  const { data, info } = await sharp({
    text: {
      text: `<span foreground="#211f1f">${escapedName}</span>`,
      font: 'Geist Bold 24',
      fontfile,
      dpi: 288,
      rgba: true,
    },
  }).png().toBuffer({ resolveWithObject: true })

  // Match the recipient line in the supplied artwork and fit long names on one line.
  const scale = Math.min(0.25, 496 / info.width, 25 / info.height)
  const width = info.width * scale
  const height = info.height * scale
  page.drawImage(await pdf.embedPng(data), {
    x: (page.getWidth() - width) / 2, y: 511.5 - height / 2, width, height,
  })
  if (preview) {
    const label = 'LOCAL PREVIEW - SAMPLE CERTIFICATE'
    const font = await pdf.embedFont(StandardFonts.HelveticaBold)
    const size = 11
    page.drawText(label, {
      x: (page.getWidth() - font.widthOfTextAtSize(label, size)) / 2,
      y: 454, font, size, color: rgb(0.45, 0.2, 0.1),
    })
  }

  return new Response(new Uint8Array(await pdf.save()), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': 'attachment; filename="top100-2026-award-certificate.pdf"',
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  })
}
