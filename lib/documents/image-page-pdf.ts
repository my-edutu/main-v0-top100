// One A4 page containing the exact JPEG shown in the dashboard preview.
export function pagePdf(jpeg: Buffer, link?: { url: URL; rect: [number, number, number, number] }) {
  const content = 'q 595.28 0 0 841.89 0 0 cm /PageImage Do Q'
  const objects = [
    Buffer.from('<< /Type /Catalog /Pages 2 0 R >>'),
    Buffer.from('<< /Type /Pages /Kids [3 0 R] /Count 1 >>'),
    Buffer.from(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /PageImage 4 0 R >> >> /Contents 5 0 R${link ? ' /Annots [6 0 R]' : ''} >>`),
    Buffer.concat([Buffer.from(`<< /Type /XObject /Subtype /Image /Width 989 /Height 1400 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`), jpeg, Buffer.from('\nendstream')]),
    Buffer.from(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`),
  ]
  if (link) {
    const uri = link.url.href.replace(/[\\()]/g, character => `\\${character}`)
    objects.push(Buffer.from(`<< /Type /Annot /Subtype /Link /Rect [${link.rect.join(' ')}] /Border [0 0 0] /A << /S /URI /URI (${uri}) >> >>`))
  }
  const size = objects.length + 1
  const parts = [Buffer.from('%PDF-1.4\n')]
  const offsets = ['0000000000 65535 f ']
  let length = parts[0].length
  objects.forEach((object, index) => {
    offsets.push(String(length).padStart(10, '0') + ' 00000 n ')
    const part = Buffer.concat([Buffer.from(`${index+1} 0 obj\n`), object, Buffer.from('\nendobj\n')])
    parts.push(part)
    length += part.length
  })
  parts.push(Buffer.from(`xref\n0 ${size}\n${offsets.join('\n')}\ntrailer\n<< /Size ${size} /Root 1 0 R >>\nstartxref\n${length}\n%%EOF\n`))
  return Buffer.concat(parts)
}
