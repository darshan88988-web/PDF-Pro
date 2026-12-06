function multiplyTransforms(first, second) {
  return [
    first[0] * second[0] + first[2] * second[1],
    first[1] * second[0] + first[3] * second[1],
    first[0] * second[2] + first[2] * second[3],
    first[1] * second[2] + first[3] * second[3],
    first[0] * second[4] + first[2] * second[5] + first[4],
    first[1] * second[4] + first[3] * second[5] + first[5],
  ]
}

function mapFontFamily(fontName, styleFontFamily) {
  const fontNameHint = (fontName || '').toLowerCase()
  const styleHint = (styleFontFamily || '').toLowerCase()
  const description = `${fontNameHint} ${styleHint}`
  const families = [
    ['Playfair Display', /playfair/],
    ['Merriweather', /merriweather/],
    ['Montserrat', /montserrat/],
    ['Open Sans', /open.?sans/],
    ['Poppins', /poppins/],
    ['Roboto', /roboto/],
    ['Lato', /lato/],
    ['Inter', /inter/],
    ['Georgia', /georgia/],
    ['Verdana', /verdana/],
    ['Courier New', /courier|mono|typewriter|fixed.?pitch/],
    ['Arial', /arial|helvetica/],
    ['Times New Roman', /times|roman|garamond|baskerville|palatino|cambria/],
  ]
  const knownFamily = families.find(([, pattern]) => pattern.test(description))
  if (knownFamily) return knownFamily[0]
  if (/sans.?serif/.test(styleHint)) return 'Inter'
  if (/serif/.test(styleHint)) return 'Times New Roman'
  if (/mono/.test(styleHint)) return 'Courier New'
  return 'Inter'
}

function hasSkewedTransform(transform) {
  const [a, b, c, d] = transform
  const firstLength = Math.hypot(a, b)
  const secondLength = Math.hypot(c, d)
  if (!firstLength || !secondLength) return false
  return Math.abs(a * c + b * d) / (firstLength * secondLength) > 0.08
}

function getFragment(item, styles, viewport, outputScale) {
  const transform = multiplyTransforms(viewport.transform, item.transform)
  const angle = Math.atan2(transform[1], transform[0])
  const unitScale = Math.hypot(viewport.transform[0], viewport.transform[1])
  const fontSize = Math.hypot(transform[2], transform[3]) * outputScale
  const width = Math.abs(item.width * unitScale * outputScale)
  if (!item.str.trim() || fontSize < 1 || width < 1) return null

  const style = styles[item.fontName] || {}
  const fontDescription = `${item.fontName || ''} ${style.fontFamily || ''} ${style.fontWeight || ''} ${style.fontStyle || ''}`
  const fontWeight = /bold|black|heavy|demi|semibold|700|800|900/i.test(fontDescription)
    ? 'bold'
    : 'normal'
  const fontStyle = /italic|oblique|slant/i.test(fontDescription) || hasSkewedTransform(item.transform)
    ? 'italic'
    : 'normal'
  const ascent = Number.isFinite(style.ascent) ? style.ascent : 0.8
  const descent = Number.isFinite(style.descent) ? Math.abs(style.descent) : 0.2
  const baselineX = transform[4] * outputScale
  const baselineY = transform[5] * outputScale
  const directionX = Math.cos(angle)
  const directionY = Math.sin(angle)
  const normalX = Math.sin(angle)
  const normalY = -Math.cos(angle)
  const ascentDistance = fontSize * ascent
  const descentDistance = fontSize * descent
  const start = { x: baselineX, y: baselineY }
  const end = {
    x: baselineX + directionX * width,
    y: baselineY + directionY * width,
  }
  const corners = [
    { x: start.x + normalX * ascentDistance, y: start.y + normalY * ascentDistance },
    { x: end.x + normalX * ascentDistance, y: end.y + normalY * ascentDistance },
    { x: start.x - normalX * descentDistance, y: start.y - normalY * descentDistance },
    { x: end.x - normalX * descentDistance, y: end.y - normalY * descentDistance },
  ]
  const left = Math.min(...corners.map((point) => point.x))
  const top = Math.min(...corners.map((point) => point.y))
  const right = Math.max(...corners.map((point) => point.x))
  const bottom = Math.max(...corners.map((point) => point.y))
  const fallbackFontFamily = mapFontFamily(item.fontName, style.fontFamily)

  return {
    text: item.str,
    fontName: item.fontName,
    pdfLoadedFontName: item.fontName,
    sourceFontFamily: style.fontFamily || '',
    fallbackFontFamily,
    fontFamily: fallbackFontFamily,
    fontSize,
    fontWeight,
    fontStyle,
    angle: angle * 180 / Math.PI,
    direction: item.dir,
    baseline: -Math.sin(angle) * baselineX + Math.cos(angle) * baselineY,
    start: baselineX * directionX + baselineY * directionY,
    width,
    left,
    top,
    boundsWidth: right - left,
    boundsHeight: bottom - top,
    hasEOL: item.hasEOL,
  }
}

function sameLine(first, next) {
  const angleDistance = Math.abs(first.angle - next.angle)
  const normalizedAngleDistance = Math.min(angleDistance, 360 - angleDistance)
  const baselineTolerance = Math.max(2, Math.min(first.fontSize, next.fontSize) * 0.28)
  return normalizedAngleDistance <= 2 && Math.abs(first.baseline - next.baseline) <= baselineTolerance
}

function toBlocks(fragments) {
  const lineGroups = []
  for (const fragment of fragments) {
    let group = lineGroups.find((candidate) => sameLine(candidate[0], fragment))
    if (!group) {
      group = []
      lineGroups.push(group)
    }
    group.push(fragment)
  }

  const blocks = []
  for (const group of lineGroups) {
    group.sort((first, next) => first.start - next.start)
    let current = []
    let previous
    const flush = () => {
      if (!current.length) return
      const first = current[0]
      const texts = []
      for (let index = 0; index < current.length; index += 1) {
        const fragment = current[index]
        if (index && !/\s$/.test(texts[texts.length - 1]) && !/^\s/.test(fragment.text)) {
          const gap = fragment.start - (current[index - 1].start + current[index - 1].width)
          if (gap > Math.max(2, fragment.fontSize * 0.12)) texts.push(' ')
        }
        texts.push(fragment.text)
      }
      const left = Math.min(...current.map((fragment) => fragment.left))
      const top = Math.min(...current.map((fragment) => fragment.top))
      const right = Math.max(...current.map((fragment) => fragment.left + fragment.boundsWidth))
      const bottom = Math.max(...current.map((fragment) => fragment.top + fragment.boundsHeight))
      blocks.push({
        id: crypto.randomUUID(),
        text: texts.join(''),
        left,
        top,
        width: Math.max(1, right - left),
        height: Math.max(1, bottom - top),
        fontSize: first.fontSize,
        fontName: first.fontName,
        pdfLoadedFontName: first.pdfLoadedFontName,
        sourceFontFamily: first.sourceFontFamily,
        fallbackFontFamily: first.fallbackFontFamily,
        fontFamily: first.fontFamily,
        fontWeight: first.fontWeight,
        fontStyle: first.fontStyle,
        angle: first.angle,
      })
      current = []
      previous = null
    }

    for (const fragment of group) {
      const gap = previous ? fragment.start - (previous.start + previous.width) : 0
      const distant = previous && gap > Math.max(28, fragment.fontSize * 3)
      const styleChanged = previous && (
        fragment.fontName !== current[0].fontName
        || fragment.fontFamily !== current[0].fontFamily
        || fragment.fontWeight !== current[0].fontWeight
        || fragment.fontStyle !== current[0].fontStyle
      )
      if (distant || styleChanged) flush()
      current.push(fragment)
      previous = fragment
      if (fragment.hasEOL) flush()
    }
    flush()
  }
  return blocks.sort((first, next) => first.top - next.top || first.left - next.left)
}

export function extractPdfTextBlocks(textContent, viewport, outputScale = 1) {
  const styles = textContent.styles || {}
  const fragments = textContent.items
    .filter((item) => typeof item.str === 'string' && item.str.trim())
    .map((item) => getFragment(item, styles, viewport, outputScale))
    .filter(Boolean)

  return toBlocks(fragments)
}
