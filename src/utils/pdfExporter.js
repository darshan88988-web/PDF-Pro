import { degrees, PDFDocument, rgb } from 'pdf-lib'
import { StaticCanvas } from 'fabric'

function colorToRgb(color) {
  const hex = /^#?([0-9a-f]{6})$/i.exec(color || '')
  if (!hex) return rgb(1, 1, 1)
  const value = hex[1]
  return rgb(
    Number.parseInt(value.slice(0, 2), 16) / 255,
    Number.parseInt(value.slice(2, 4), 16) / 255,
    Number.parseInt(value.slice(4, 6), 16) / 255,
  )
}

function getFontFamilyList(fontFamily) {
  const family = fontFamily || 'Arial'
  if (family.includes(',')) return family
  return `"${family.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`
}

async function renderOverlay(page, renderScale) {
  const width = Math.max(1, Math.round(page.width * renderScale))
  const height = Math.max(1, Math.round(page.height * renderScale))
  const textObjects = (page.objects?.objects || [])
    .filter((object) => ['textbox', 'itext', 'text'].includes((object.type || '').toLowerCase()))
  const fontSpecs = new Set(textObjects.map((object) => (
    `${object.fontStyle || 'normal'} ${object.fontWeight || 'normal'} ${object.fontSize || 16}px ${getFontFamilyList(object.fontFamily)}`
  )))
  await Promise.all([...fontSpecs].map((font) => document.fonts.load(font)))
  const element = document.createElement('canvas')
  const canvas = new StaticCanvas(element, {
    width,
    height,
    backgroundColor: 'transparent',
    renderOnAddRemove: false,
  })
  try {
    await canvas.loadFromJSON(page.objects || { objects: [] })
    canvas.renderAll()
    const dataUrl = canvas.toDataURL({ format: 'png', multiplier: 1 })
    const response = await fetch(dataUrl)
    if (!response.ok) throw new Error('Unable to encode page artwork.')
    return new Uint8Array(await response.arrayBuffer())
  } finally {
    canvas.dispose()
  }
}

async function rotateOverlayToPdfCoordinates(bytes, page, pdfPage, renderScale) {
  const rotation = ((page.rotation || 0) % 360 + 360) % 360
  if (!page.pdfPageNumber || rotation === 0) return bytes

  const target = document.createElement('canvas')
  target.width = Math.max(1, Math.round(pdfPage.getWidth() * renderScale))
  target.height = Math.max(1, Math.round(pdfPage.getHeight() * renderScale))
  const context = target.getContext('2d')
  if (!context) throw new Error('Unable to prepare the rotated page artwork.')
  const blob = new Blob([bytes], { type: 'image/png' })
  const image = await createImageBitmap(blob)

  if (rotation === 90) {
    context.translate(0, target.height)
    context.rotate(-Math.PI / 2)
  } else if (rotation === 180) {
    context.translate(target.width, target.height)
    context.rotate(Math.PI)
  } else if (rotation === 270) {
    context.translate(target.width, 0)
    context.rotate(Math.PI / 2)
  } else {
    throw new Error(`Unsupported PDF page rotation: ${rotation} degrees.`)
  }
  context.drawImage(image, 0, 0)
  image.close()
  const result = await fetch(target.toDataURL('image/png'))
  if (!result.ok) throw new Error('Unable to encode rotated page artwork.')
  return new Uint8Array(await result.arrayBuffer())
}

export async function downloadPdf({ pages, originalBytes, filename, renderScale = 2 }) {
  if (!pages.length) throw new Error('The document has no pages to export.')

  const output = await PDFDocument.create()
  let original
  if (originalBytes) {
    original = await PDFDocument.load(originalBytes, { ignoreEncryption: false })
  }

  for (const page of pages) {
    let pdfPage
    if (original && page.pdfPageNumber) {
      const [copied] = await output.copyPages(original, [page.pdfPageNumber - 1])
      pdfPage = output.addPage(copied)
      if (page.rotation !== undefined) pdfPage.setRotation(degrees(page.rotation))
    } else {
      pdfPage = output.addPage([page.width, page.height])
      pdfPage.drawRectangle({
        x: 0,
        y: 0,
        width: page.width,
        height: page.height,
        color: colorToRgb(page.background),
      })
    }

    const overlay = await rotateOverlayToPdfCoordinates(
      await renderOverlay(page, renderScale),
      page,
      pdfPage,
      renderScale,
    )
    const overlayImage = await output.embedPng(overlay)
    pdfPage.drawImage(overlayImage, {
      x: 0,
      y: 0,
      width: pdfPage.getWidth(),
      height: pdfPage.getHeight(),
    })
  }

  const bytes = await output.save()
  const blob = new Blob([bytes], { type: 'application/pdf' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename || 'PDFPro-export.pdf'
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
