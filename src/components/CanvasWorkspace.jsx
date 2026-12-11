import {
  forwardRef, useEffect, useImperativeHandle, useRef, useState,
} from 'react'
import {
  Canvas, Circle, FabricImage, Group, Line, PencilBrush, Polygon, Rect, Textbox, Triangle,
} from 'fabric'

const DISPLAY_SCALE = 4 / 3
const FABRIC_CUSTOM_PROPERTIES = [
  'isExtractedPdfText',
  'isPdfTextEdited',
  'isPdfTextMask',
  'extractedTextId',
  'maskForId',
  'origRect',
  'pdfLoadedFontName',
  'fallbackFontFamily',
]

const serializeCanvas = (canvas) => canvas.toObject(FABRIC_CUSTOM_PROPERTIES)
const objectSnapshot = (object) => object?.toObject(FABRIC_CUSTOM_PROPERTIES) ?? null

function samplePdfTextColors(canvasElement, rect, fontSize) {
  const context = canvasElement?.getContext('2d')
  if (!context) throw new Error('The rendered PDF background is unavailable for text replacement.')
  const width = canvasElement.width
  const height = canvasElement.height
  const x = Math.round(rect.left)
  const y = Math.round(rect.top)
  const right = Math.round(rect.left + rect.width)
  const bottom = Math.round(rect.top + rect.height)
  const inset = 4
  const sampleLeft = Math.max(0, x - inset)
  const sampleTop = Math.max(0, y - inset)
  const sampleRight = Math.min(width, right + inset + 1)
  const sampleBottom = Math.min(height, bottom + inset + 1)
  const sampleWidth = sampleRight - sampleLeft
  const sampleHeight = sampleBottom - sampleTop
  if (sampleWidth < 1 || sampleHeight < 1) {
    throw new Error('The rendered PDF text bounds are outside the page.')
  }
  const imageData = context.getImageData(sampleLeft, sampleTop, sampleWidth, sampleHeight).data
  const points = [
    [x + inset, y - inset], [(x + right) / 2, y - inset], [right - inset, y - inset],
    [x + inset, bottom + inset], [(x + right) / 2, bottom + inset], [right - inset, bottom + inset],
    [x - inset, y + rect.height / 2], [right + inset, y + rect.height / 2],
  ].map(([sampleX, sampleY]) => {
    const absoluteX = Math.min(width - 1, Math.max(0, Math.round(sampleX)))
    const absoluteY = Math.min(height - 1, Math.max(0, Math.round(sampleY)))
    return [absoluteX - sampleLeft, absoluteY - sampleTop]
  })
  const colors = points.map(([sampleX, sampleY]) => {
    const offset = (sampleY * sampleWidth + sampleX) * 4
    const red = imageData[offset]
    const green = imageData[offset + 1]
    const blue = imageData[offset + 2]
    return [red, green, blue]
  })
  const channelMedian = (channel) => {
    const sorted = colors.map((color) => color[channel]).sort((a, b) => a - b)
    return sorted[Math.floor(sorted.length / 2)]
  }
  const background = [channelMedian(0), channelMedian(1), channelMedian(2)]
  let foreground = background
  let maxContrast = 0
  const inkLeft = Math.max(0, x)
  const inkTop = Math.max(0, y)
  const inkRight = Math.min(width, right)
  const inkBottom = Math.min(height, bottom)
  for (let pixelY = inkTop; pixelY < inkBottom; pixelY += 1) {
    for (let pixelX = inkLeft; pixelX < inkRight; pixelX += 1) {
      const offset = ((pixelY - sampleTop) * sampleWidth + pixelX - sampleLeft) * 4
      const candidate = [imageData[offset], imageData[offset + 1], imageData[offset + 2]]
      const contrast = Math.abs(candidate[0] - background[0])
        + Math.abs(candidate[1] - background[1])
        + Math.abs(candidate[2] - background[2])
      if (contrast > maxContrast) {
        maxContrast = contrast
        foreground = candidate
      }
    }
  }
  const inkWidth = Math.max(0, inkRight - inkLeft)
  const inkHeight = Math.max(0, inkBottom - inkTop)
  const inkMask = new Uint8Array(inkWidth * inkHeight)
  const threshold = Math.max(24, maxContrast * 0.18)
  let inkPixels = 0
  let minX = inkWidth
  let minY = inkHeight
  let maxX = -1
  let maxY = -1
  for (let localY = 0; localY < inkHeight; localY += 1) {
    for (let localX = 0; localX < inkWidth; localX += 1) {
      const sourceOffset = ((inkTop + localY - sampleTop) * sampleWidth + inkLeft + localX - sampleLeft) * 4
      const contrast = Math.abs(imageData[sourceOffset] - background[0])
        + Math.abs(imageData[sourceOffset + 1] - background[1])
        + Math.abs(imageData[sourceOffset + 2] - background[2])
      if (contrast < threshold) continue
      inkMask[localY * inkWidth + localX] = 1
      inkPixels += 1
      minX = Math.min(minX, localX)
      minY = Math.min(minY, localY)
      maxX = Math.max(maxX, localX)
      maxY = Math.max(maxY, localY)
    }
  }
  let inkDensity = 0
  let strokeRatio = 0
  if (inkPixels && inkWidth && inkHeight) {
    const inkSpanWidth = maxX - minX + 1
    const inkSpanHeight = maxY - minY + 1
    inkDensity = inkPixels / (inkSpanWidth * inkSpanHeight)
    const horizontalRuns = new Uint32Array(inkMask.length)
    const verticalRuns = new Uint32Array(inkMask.length)
    for (let row = 0; row < inkHeight; row += 1) {
      let column = 0
      while (column < inkWidth) {
        const index = row * inkWidth + column
        if (!inkMask[index]) {
          column += 1
          continue
        }
        const start = column
        while (column < inkWidth && inkMask[row * inkWidth + column]) column += 1
        for (let runColumn = start; runColumn < column; runColumn += 1) {
          horizontalRuns[row * inkWidth + runColumn] = column - start
        }
      }
    }
    for (let column = 0; column < inkWidth; column += 1) {
      let row = 0
      while (row < inkHeight) {
        const index = row * inkWidth + column
        if (!inkMask[index]) {
          row += 1
          continue
        }
        const start = row
        while (row < inkHeight && inkMask[row * inkWidth + column]) row += 1
        for (let runRow = start; runRow < row; runRow += 1) {
          verticalRuns[runRow * inkWidth + column] = row - start
        }
      }
    }
    const strokeHistogram = new Uint32Array(Math.max(inkWidth, inkHeight) + 1)
    let strokeCount = 0
    for (let index = 0; index < inkMask.length; index += 1) {
      if (!inkMask[index]) continue
      strokeHistogram[Math.min(horizontalRuns[index], verticalRuns[index])] += 1
      strokeCount += 1
    }
    const upperQuartileTarget = Math.ceil(strokeCount * 0.75)
    let accumulatedStrokes = 0
    let upperQuartile = 0
    for (let thickness = 1; thickness < strokeHistogram.length; thickness += 1) {
      accumulatedStrokes += strokeHistogram[thickness]
      if (accumulatedStrokes >= upperQuartileTarget) {
        upperQuartile = thickness
        break
      }
    }
    strokeRatio = upperQuartile / Math.max(1, fontSize || rect.height)
  }
  const toHex = (color) => `#${color.map((channel) => channel.toString(16).padStart(2, '0')).join('')}`
  return {
    backgroundColor: toHex(background),
    foregroundColor: maxContrast > 0 ? toHex(foreground) : '#202124',
    isVisuallyBold: strokeRatio >= 0.14 || (strokeRatio >= 0.1 && inkDensity >= 0.32),
  }
}

function getRectAnchors(rect) {
  return {
    horizontal: [rect.left, rect.left + rect.width / 2, rect.left + rect.width],
    vertical: [rect.top, rect.top + rect.height / 2, rect.top + rect.height],
  }
}

function getNearestSnap(sourceAnchors, targetAnchors, tolerance) {
  let nearest = null
  for (const source of sourceAnchors) {
    for (const target of targetAnchors) {
      const delta = target - source
      if (Math.abs(delta) <= tolerance && (!nearest || Math.abs(delta) < Math.abs(nearest.delta))) {
        nearest = { delta, guide: target }
      }
    }
  }
  return nearest
}

function getPdfFontStack(pdfLoadedFontName, fallbackFontFamily) {
  const fallback = fallbackFontFamily || 'Inter'
  if (!pdfLoadedFontName) return fallback
  const escapeFamily = (family) => `"${String(family).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`
  const genericFamily = /times|georgia|playfair|merriweather/i.test(fallback)
    ? 'serif'
    : /courier/i.test(fallback)
      ? 'monospace'
      : 'sans-serif'
  return `${escapeFamily(pdfLoadedFontName)}, ${escapeFamily(fallback)}, ${genericFamily}`
}

function getExtractedTextFontStyle(block, pdfFont) {
  const fallbackName = `${pdfFont?.fallbackName || ''} ${block.sourceFontFamily || ''}`.toLowerCase()
  let fallbackFontFamily = block.fallbackFontFamily || block.fontFamily || 'Inter'
  if (/mono/.test(fallbackName)) {
    fallbackFontFamily = 'Courier New'
  } else if (/serif/.test(fallbackName) && !/sans/.test(fallbackName) && !['Georgia', 'Times New Roman'].includes(fallbackFontFamily)) {
    fallbackFontFamily = 'Times New Roman'
  } else if (isUnknownPdfFont(block.fontName) && /sans/.test(fallbackName) && fallbackFontFamily === 'Arial') {
    fallbackFontFamily = 'Inter'
  }
  const pdfLoadedFontName = pdfFont?.loadedName || block.pdfLoadedFontName || block.fontName
  return {
    fontFamily: getPdfFontStack(pdfLoadedFontName, fallbackFontFamily),
    pdfLoadedFontName,
    fallbackFontFamily,
    fontWeight: pdfFont?.bold || pdfFont?.black ? 'bold' : block.fontWeight || 'normal',
    fontStyle: pdfFont?.italic ? 'italic' : block.fontStyle || 'normal',
  }
}

function isUnknownPdfFont(fontName) {
  return /^(?:F\d+|g_[\w]+|CIDFont(?:\+F?\d+)?)$/i.test(fontName || '')
}

const CanvasWorkspace = forwardRef(function CanvasWorkspace({
  page, canvasRevision, theme, selectedObject, drawingSettings, pdfDocument, onCanvasChange, onSelectionChange, zoom,
  renderScale, onRenderError,
}, ref) {
  const fabricElement = useRef(null)
  const backgroundElement = useRef(null)
  const viewportElement = useRef(null)
  const canvasRef = useRef(null)
  const makeExtractedEditableRef = useRef(null)
  const objectsRef = useRef(page.objects)
  const drawingSettingsRef = useRef(drawingSettings)
  const themeRef = useRef(theme)
  const zoomRef = useRef(zoom)
  const changeRef = useRef(onCanvasChange)
  const [guides, setGuides] = useState({ vertical: [], horizontal: [] })
  const [hoveredExtractedText, setHoveredExtractedText] = useState(null)
  const [selectedTextBounds, setSelectedTextBounds] = useState(null)
  const [rendered, setRendered] = useState(false)
  const width = Math.max(1, Math.round(page.width * renderScale))
  const height = Math.max(1, Math.round(page.height * renderScale))
  const cssScale = DISPLAY_SCALE * zoom / 100 / renderScale

  objectsRef.current = page.objects
  drawingSettingsRef.current = drawingSettings
  themeRef.current = theme
  zoomRef.current = zoom
  changeRef.current = onCanvasChange

  useEffect(() => {
    let cancelled = false
    let canvas
    let renderCanvas = null
    let renderTask = null
    let isLoading = true
    let suppressSync = false
    let hoveredTextId = null
    setRendered(false)
    setGuides({ vertical: [], horizontal: [] })
    setHoveredExtractedText(null)
    setSelectedTextBounds(null)

    const persistObjects = (track = true) => {
      if (!isLoading && !suppressSync && canvas) {
        changeRef.current(serializeCanvas(canvas), { track })
      }
    }
    const syncObjects = () => persistObjects()
    const reportSelection = () => {
      const active = canvas?.getActiveObject()
      if (active && ['IText', 'Textbox', 'Text'].includes(active.type)) {
        const accent = themeRef.current === 'dark' ? '#6366f1' : '#4f46e5'
        active.set({
          borderColor: accent,
          cornerColor: '#ffffff',
          cornerStrokeColor: accent,
          cornerSize: 8,
          borderScaleFactor: 1.5,
          cornerStyle: 'rect',
          transparentCorners: false,
        })
        active.setControlsVisibility({ mt: false, mb: false, ml: false, mr: false, mtr: false })
        setSelectedTextBounds(active.getBoundingRect())
      } else {
        setSelectedTextBounds(null)
      }
      onSelectionChange(objectSnapshot(active))
    }
    const updateHoveredText = (target) => {
      const isText = ['IText', 'Textbox', 'Text'].includes(target?.type)
      const nextId = isText ? target.extractedTextId || target : null
      if (nextId === hoveredTextId) return
      hoveredTextId = nextId
      setHoveredExtractedText(nextId ? target.getBoundingRect() : null)
    }
    const makeExtractedTextEditable = (target) => {
      if (!target?.isExtractedPdfText || target.isPdfTextEdited) return
      try {
        const origRect = { ...target.origRect }
        const block = page.extractedText?.find((item) => item.id === target.extractedTextId)
        const colors = samplePdfTextColors(backgroundElement.current, origRect, target.fontSize)
        const originalStyle = block
          ? getExtractedTextFontStyle(block)
          : { fontFamily: target.fontFamily, fontWeight: target.fontWeight, fontStyle: target.fontStyle }
        const fontWeight = target.fontWeight === 'bold'
          || originalStyle.fontWeight === 'bold'
          || colors.isVisuallyBold
          ? 'bold'
          : 'normal'
        const pdfLoadedFontName = target.pdfLoadedFontName
          || originalStyle.pdfLoadedFontName
          || block?.pdfLoadedFontName
        const fallbackFontFamily = target.fallbackFontFamily
          || originalStyle.fallbackFontFamily
          || block?.fallbackFontFamily
          || 'Inter'
        const mask = new Rect({
          left: origRect.left,
          top: origRect.top,
          width: origRect.width,
          height: origRect.height,
          fill: colors.backgroundColor,
          stroke: null,
          strokeWidth: 0,
          selectable: false,
          evented: false,
          objectCaching: false,
          isPdfTextMask: true,
          maskForId: target.extractedTextId,
          origRect,
        })
        suppressSync = true
        canvas.add(mask)
        canvas.sendObjectToBack(mask)
        target.set({
          fontFamily: pdfLoadedFontName
            ? getPdfFontStack(pdfLoadedFontName, fallbackFontFamily)
            : originalStyle.fontFamily || target.fontFamily || fallbackFontFamily,
          pdfLoadedFontName,
          fallbackFontFamily,
          fontWeight,
          fontStyle: target.fontStyle === 'italic' || originalStyle.fontStyle === 'italic' ? 'italic' : 'normal',
          fill: colors.foregroundColor,
          stroke: null,
          isPdfTextEdited: true,
        })
        target.initDimensions()
        target.setCoords()
        suppressSync = false
        canvas.setActiveObject(target)
        canvas.requestRenderAll()
        persistObjects()
        onSelectionChange(objectSnapshot(target))
        updateHoveredText(null)
      } catch (error) {
        suppressSync = false
        onRenderError(error)
      }
    }
    makeExtractedEditableRef.current = makeExtractedTextEditable

    canvas = new Canvas(fabricElement.current, {
      width,
      height,
      backgroundColor: 'transparent',
      preserveObjectStacking: true,
      selection: true,
      stopContextMenu: true,
      fireRightClick: false,
    })
    canvasRef.current = canvas
    canvas.on('object:added', syncObjects)
    canvas.on('object:modified', (event) => {
      syncObjects()
      if (event.target) {
        onSelectionChange(objectSnapshot(event.target))
        if (['IText', 'Textbox', 'Text'].includes(event.target.type)) {
          setSelectedTextBounds(event.target.getBoundingRect())
        }
      }
    })
    canvas.on('object:removed', syncObjects)
    canvas.on('text:changed', syncObjects)
    canvas.on('selection:created', reportSelection)
    canvas.on('selection:updated', reportSelection)
    canvas.on('selection:cleared', () => onSelectionChange(null))
    canvas.on('mouse:over', ({ target }) => {
      updateHoveredText(target)
    })
    canvas.on('mouse:move', ({ target }) => updateHoveredText(target))
    canvas.on('mouse:out', () => updateHoveredText(null))
    canvas.on('mouse:down', ({ target }) => {
      updateHoveredText(target)
      if (target?.isExtractedPdfText) makeExtractedTextEditable(target)
    })
    canvas.on('mouse:dblclick', ({ target }) => {
      if (target?.isType('IText', 'Textbox')) {
        makeExtractedTextEditable(target)
        canvas.setActiveObject(target)
        target.enterEditing()
        target.selectAll()
      }
    })
    canvas.on('mouse:up', () => setGuides({ vertical: [], horizontal: [] }))
    canvas.on('object:moving', ({ target }) => {
      if (!target) return
      const bounds = target.getBoundingRect()
      const anchors = getRectAnchors(bounds)
      const horizontalTargets = [width / 2]
      const verticalTargets = [height / 2]
      for (const object of canvas.getObjects()) {
        if (object === target || object.isPdfTextMask || !object.visible) continue
        const otherAnchors = getRectAnchors(object.getBoundingRect())
        horizontalTargets.push(...otherAnchors.horizontal)
        verticalTargets.push(...otherAnchors.vertical)
      }
      const tolerance = 5 / (DISPLAY_SCALE * zoomRef.current / 100 / renderScale)
      const horizontalSnap = getNearestSnap(anchors.horizontal, horizontalTargets, tolerance)
      const verticalSnap = getNearestSnap(anchors.vertical, verticalTargets, tolerance)
      if (horizontalSnap) target.set('left', Number(target.left) + horizontalSnap.delta)
      if (verticalSnap) target.set('top', Number(target.top) + verticalSnap.delta)
      target.setCoords()
      setGuides({
        vertical: horizontalSnap ? [horizontalSnap.guide] : [],
        horizontal: verticalSnap ? [verticalSnap.guide] : [],
      })
    })
    canvas.on('object:modified', () => setGuides({ vertical: [], horizontal: [] }))
    const handleArrowNudge = (event) => {
      const active = canvas.getActiveObject()
      if (!active || active.isEditing) return
      const eventTarget = event.target
      if (eventTarget?.isContentEditable || /^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(eventTarget?.tagName || '')) return
      const directions = {
        ArrowLeft: [-1, 0],
        ArrowRight: [1, 0],
        ArrowUp: [0, -1],
        ArrowDown: [0, 1],
      }
      const direction = directions[event.key]
      if (!direction) return
      event.preventDefault()
      const distance = (event.shiftKey ? 10 : 1)
        / (DISPLAY_SCALE * zoomRef.current / 100 / renderScale)
      active.set({
        left: Number(active.left) + direction[0] * distance,
        top: Number(active.top) + direction[1] * distance,
      })
      active.setCoords()
      canvas.requestRenderAll()
      persistObjects()
      onSelectionChange(objectSnapshot(active))
    }
    window.addEventListener('keydown', handleArrowNudge)

    const loadPage = async () => {
      const resolvedFonts = new Map()
      try {
        if (pdfDocument && page.pdfPageNumber) {
          const pdfPage = await pdfDocument.getPage(page.pdfPageNumber)
          if (cancelled) return
          const viewport = pdfPage.getViewport({
            scale: renderScale,
            rotation: page.rotation ?? pdfPage.rotate,
          })
          renderCanvas = document.createElement('canvas')
          renderCanvas.width = Math.ceil(viewport.width)
          renderCanvas.height = Math.ceil(viewport.height)
          const context = renderCanvas.getContext('2d', { alpha: false, willReadFrequently: true })
          if (!context) throw new Error('Unable to allocate the PDF page render canvas.')
          context.fillStyle = '#ffffff'
          context.fillRect(0, 0, renderCanvas.width, renderCanvas.height)
          renderTask = pdfPage.render({ canvasContext: context, viewport })
          await renderTask.promise
          renderTask = null
          if (cancelled) return
          for (const block of page.extractedText || []) {
            if (block.fontName && !resolvedFonts.has(block.fontName)) {
              resolvedFonts.set(block.fontName, pdfPage.commonObjs.get(block.fontName))
            }
          }
          const bg = backgroundElement.current
          bg.width = renderCanvas.width
          bg.height = renderCanvas.height
          const backgroundContext = bg.getContext('2d', { alpha: false, willReadFrequently: true })
          if (!backgroundContext) throw new Error('Unable to display the rendered PDF page.')
          backgroundContext.drawImage(renderCanvas, 0, 0)
        } else if (backgroundElement.current) {
          const bg = backgroundElement.current
          bg.width = width
          bg.height = height
        }
        await canvas.loadFromJSON(objectsRef.current || { objects: [] })
        if (cancelled) return
        const extractedBlocks = new Map((page.extractedText || []).map((block) => [block.id, block]))
        for (const object of canvas.getObjects()) {
          if (!object.isExtractedPdfText || object.isPdfTextEdited) continue
          const block = extractedBlocks.get(object.extractedTextId)
          const pdfFont = block && resolvedFonts.get(block.fontName)
          if (!block || !pdfFont) continue
          object.set(getExtractedTextFontStyle(block, pdfFont))
          object.initDimensions()
          object.setCoords()
        }
        let addedExtractedText = false
        const existingExtractedIds = new Set(
          canvas.getObjects().map((object) => object.extractedTextId).filter(Boolean),
        )
        for (const block of page.extractedText || []) {
          if (existingExtractedIds.has(block.id)) continue
          const origRect = {
            left: block.left,
            top: block.top,
            width: block.width,
            height: block.height,
          }
          const pdfFont = resolvedFonts.get(block.fontName)
          canvas.add(new Textbox(block.text, {
            left: block.left,
            top: block.top,
            width: block.width,
            angle: block.angle,
            originX: 'left',
            originY: 'top',
            ...getExtractedTextFontStyle(block, pdfFont),
            fontSize: block.fontSize,
            lineHeight: 1,
            charSpacing: 0,
            padding: 0,
            fill: 'rgba(0, 0, 0, 0)',
            stroke: null,
            strokeWidth: 0,
            opacity: 1,
            editable: true,
            splitByGrapheme: false,
            objectCaching: false,
            transparentCorners: false,
            cornerStyle: 'circle',
            isExtractedPdfText: true,
            isPdfTextEdited: false,
            extractedTextId: block.id,
            origRect,
          }))
          addedExtractedText = true
        }
        if (cancelled) return
        const currentDrawingSettings = drawingSettingsRef.current
        canvas.isDrawingMode = currentDrawingSettings.enabled
        canvas.selection = !currentDrawingSettings.enabled
        canvas.forEachObject((object) => { object.selectable = !currentDrawingSettings.enabled })
        if (currentDrawingSettings.enabled) {
          canvas.freeDrawingBrush = new PencilBrush(canvas)
          canvas.freeDrawingBrush.color = currentDrawingSettings.color
          canvas.freeDrawingBrush.width = currentDrawingSettings.width * renderScale
        }
        canvas.renderAll()
        isLoading = false
        if (addedExtractedText) persistObjects(false)
        setRendered(true)
      } catch (error) {
        if (!cancelled) onRenderError(error)
      } finally {
        renderTask = null
        if (renderCanvas) {
          renderCanvas.width = 0
          renderCanvas.height = 0
          renderCanvas = null
        }
      }
    }
    loadPage()

    return () => {
      cancelled = true
      renderTask?.cancel()
      window.removeEventListener('keydown', handleArrowNudge)
      if (makeExtractedEditableRef.current === makeExtractedTextEditable) {
        makeExtractedEditableRef.current = null
      }
      canvasRef.current = null
      canvas.dispose()
    }
  }, [page.id, page.pdfPageNumber, page.rotation, page.width, page.height, page.extractedText, canvasRevision, pdfDocument, renderScale, width, height, onRenderError, onSelectionChange])

  useImperativeHandle(ref, () => ({
    saveCurrentPage() {
      const canvas = canvasRef.current
      if (canvas) changeRef.current(serializeCanvas(canvas))
    },
    getCanvas() {
      return canvasRef.current
    },
    fitToScreen() {
      const viewport = viewportElement.current
      if (!viewport) return 100
      const availableWidth = Math.max(100, viewport.clientWidth - 100)
      const availableHeight = Math.max(100, viewport.clientHeight - 100)
      return Math.max(25, Math.min(200, Math.floor(Math.min(
        availableWidth / (page.width * DISPLAY_SCALE),
        availableHeight / (page.height * DISPLAY_SCALE),
      ) * 100)))
    },
    addText(preset = 'body') {
      const canvas = canvasRef.current
      if (!canvas) return
      const styles = {
        heading: { text: 'Add a heading', fontSize: 64, fontWeight: 'bold', width: width * 0.72, fontFamily: 'Arial' },
        subheading: { text: 'Add a subheading', fontSize: 36, fontWeight: 'normal', width: width * 0.72 },
        body: { text: 'Add body text', fontSize: 28, fontWeight: 'normal', width: width * 0.68 },
        editorial: { text: 'An editorial title', fontSize: 62, fontWeight: 'bold', width: width * 0.78, fontFamily: 'Georgia' },
      }
      const style = styles[preset] || styles.body
      const textbox = new Textbox(style.text, {
        left: width * 0.14,
        top: height * (0.18 + canvas.getObjects().length * 0.06),
        width: style.width,
        fontFamily: style.fontFamily || 'Arial',
        fontSize: style.fontSize,
        fontWeight: style.fontWeight,
        fill: '#20212a',
        editable: true,
        splitByGrapheme: false,
        padding: 6,
        cornerStyle: 'circle',
        transparentCorners: false,
      })
      canvas.add(textbox)
      canvas.setActiveObject(textbox)
      canvas.renderAll()
      textbox.enterEditing()
      textbox.selectAll()
    },
    addElement(kind) {
      const canvas = canvasRef.current
      if (!canvas) return
      const left = width * 0.3
      const top = height * 0.32
      const common = {
        left, top, fill: '#7466ed', stroke: '#5d4ce6', strokeWidth: 2,
        opacity: 1, cornerStyle: 'circle', transparentCorners: false,
        objectCaching: false,
      }
      let object
      if (kind === 'rectangle' || kind === 'redaction') {
        object = new Rect({
          ...common,
          width: width * 0.34,
          height: height * 0.16,
          fill: kind === 'redaction' ? '#ffffff' : '#7466ed',
          stroke: kind === 'redaction' ? '#d9dce4' : '#5d4ce6',
          strokeWidth: kind === 'redaction' ? 1 : 2,
        })
      } else if (kind === 'circle') {
        object = new Circle({ ...common, radius: Math.min(width, height) * 0.1 })
      } else if (kind === 'line') {
        object = new Line([left, top, left + width * 0.34, top], {
          ...common, fill: 'transparent', stroke: '#5d4ce6', strokeWidth: 6,
        })
      } else if (kind === 'arrow') {
        const arrowLength = width * 0.28
        object = new Group([
          new Line([0, 0, arrowLength, 0], {
            stroke: '#5d4ce6', strokeWidth: 7, originX: 'left', originY: 'center',
          }),
          new Triangle({
            left: arrowLength - 17, top: -11, width: 23, height: 22,
            angle: 90, fill: '#5d4ce6', stroke: '#5d4ce6',
          }),
        ], { left, top, fill: '#5d4ce6', stroke: '#5d4ce6' })
      } else if (kind === 'star') {
        const outer = Math.min(width, height) * 0.11
        const inner = outer * 0.46
        const points = Array.from({ length: 10 }, (_, index) => {
          const radius = index % 2 === 0 ? outer : inner
          const angle = (Math.PI * index) / 5 - Math.PI / 2
          return { x: outer + radius * Math.cos(angle), y: outer + radius * Math.sin(angle) }
        })
        object = new Polygon(points, { ...common, left, top, fill: '#f4b740', stroke: '#d99420' })
      } else if (kind === 'cover-edit') {
        const cover = new Rect({
          ...common, width: width * 0.44, height: height * 0.13,
          fill: '#ffffff', stroke: '#ffffff', strokeWidth: 0,
        })
        const replacement = new Textbox('Replace this text', {
          left: left + width * 0.02, top: top + height * 0.025,
          width: width * 0.4, fontFamily: 'Arial', fontSize: 28,
          fill: '#20212a', padding: 4, editable: true,
        })
        canvas.add(cover, replacement)
        canvas.setActiveObject(replacement)
        canvas.renderAll()
        replacement.enterEditing()
        replacement.selectAll()
        return
      }
      if (object) {
        canvas.add(object)
        canvas.setActiveObject(object)
        canvas.renderAll()
      }
    },
    async addImage(dataUrl) {
      const canvas = canvasRef.current
      if (!canvas) return
      try {
        const image = await FabricImage.fromURL(dataUrl)
        const maxWidth = width * 0.55
        const maxHeight = height * 0.55
        const scale = Math.min(maxWidth / image.width, maxHeight / image.height, 1)
        image.set({
          left: (width - image.width * scale) / 2,
          top: (height - image.height * scale) / 2,
          scaleX: scale,
          scaleY: scale,
          cornerStyle: 'circle',
          transparentCorners: false,
        })
        canvas.add(image)
        canvas.setActiveObject(image)
        canvas.renderAll()
      } catch (error) {
        onRenderError(error)
      }
    },
    updateSelected(patch) {
      const canvas = canvasRef.current
      const active = canvas?.getActiveObject()
      if (!canvas || !active) return
      active.set(patch)
      if (
        ['IText', 'Textbox', 'Text'].includes(active.type)
        && Object.keys(patch).some((key) => ['fontSize', 'fontFamily', 'fontWeight', 'fontStyle', 'lineHeight', 'charSpacing', 'width'].includes(key))
      ) {
        active.initDimensions()
      }
      active.setCoords()
      canvas.renderAll()
      changeRef.current(serializeCanvas(canvas))
      onSelectionChange(objectSnapshot(active))
    },
    alignSelected(alignment) {
      const canvas = canvasRef.current
      const active = canvas?.getActiveObject()
      if (!canvas || !active) return
      const bounds = active.getBoundingRect()
      let deltaX = 0
      let deltaY = 0
      if (alignment === 'left') deltaX = -bounds.left
      if (alignment === 'center') deltaX = width / 2 - (bounds.left + bounds.width / 2)
      if (alignment === 'right') deltaX = width - (bounds.left + bounds.width)
      if (alignment === 'top') deltaY = -bounds.top
      if (alignment === 'middle') deltaY = height / 2 - (bounds.top + bounds.height / 2)
      if (alignment === 'bottom') deltaY = height - (bounds.top + bounds.height)
      active.set({
        left: Number(active.left) + deltaX,
        top: Number(active.top) + deltaY,
      })
      active.setCoords()
      canvas.requestRenderAll()
      changeRef.current(serializeCanvas(canvas))
      onSelectionChange(objectSnapshot(active))
    },
    deleteSelected() {
      const canvas = canvasRef.current
      const active = canvas?.getActiveObject()
      if (!canvas || !active) return
      makeExtractedEditableRef.current?.(active)
      canvas.remove(active)
      canvas.discardActiveObject()
      canvas.renderAll()
      onSelectionChange(null)
    },
    changeOrder(direction) {
      const canvas = canvasRef.current
      const active = canvas?.getActiveObject()
      if (!canvas || !active) return
      if (direction === 'front') canvas.bringObjectForward(active)
      else canvas.sendObjectBackwards(active)
      canvas.renderAll()
      changeRef.current(serializeCanvas(canvas))
    },
    setDrawing(settings) {
      const canvas = canvasRef.current
      if (!canvas) return
      canvas.isDrawingMode = settings.enabled
      if (settings.enabled) {
        canvas.freeDrawingBrush = new PencilBrush(canvas)
        canvas.freeDrawingBrush.color = settings.color
        canvas.freeDrawingBrush.width = settings.width * renderScale
      }
      canvas.selection = !settings.enabled
      canvas.forEachObject((object) => { object.selectable = !settings.enabled })
      canvas.renderAll()
    },
  }), [height, onRenderError, onSelectionChange, page.height, page.width, renderScale, width])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    canvas.isDrawingMode = drawingSettings.enabled
    canvas.selection = !drawingSettings.enabled
    canvas.forEachObject((object) => { object.selectable = !drawingSettings.enabled })
    if (drawingSettings.enabled) {
      canvas.freeDrawingBrush = new PencilBrush(canvas)
      canvas.freeDrawingBrush.color = drawingSettings.color
      canvas.freeDrawingBrush.width = drawingSettings.width * renderScale
    }
    canvas.renderAll()
  }, [drawingSettings, renderScale])

  useEffect(() => {
    const canvas = canvasRef.current
    const active = canvas?.getActiveObject()
    if (!canvas || !active || !['IText', 'Textbox', 'Text'].includes(active.type)) return
    const accent = theme === 'dark' ? '#6366f1' : '#4f46e5'
    active.set({ borderColor: accent, cornerStrokeColor: accent })
    canvas.requestRenderAll()
  }, [theme])

  useEffect(() => {
    const canvas = canvasRef.current
    const active = canvas?.getActiveObject()
    if (active && ['IText', 'Textbox', 'Text'].includes(active.type)) {
      setSelectedTextBounds(active.getBoundingRect())
    } else {
      setSelectedTextBounds(null)
    }
  }, [selectedObject])

  const pageWidth = width * cssScale
  const pageHeight = height * cssScale
  const textSelectionBounds = selectedTextBounds || (
    selectedObject && ['IText', 'Textbox', 'Text'].includes(selectedObject.type)
      ? {
        left: selectedObject.left || 0,
        top: selectedObject.top || 0,
        width: (selectedObject.width || 0) * (selectedObject.scaleX || 1),
        height: (selectedObject.height || 0) * (selectedObject.scaleY || 1),
      }
      : null
  )

  return (
    <div className="canvas-viewport">
      <div className="canvas-scroll-area" ref={viewportElement}>
        <div className="paper-frame" style={{ width: pageWidth, height: pageHeight }}>
          <div
            className={`paper-layer ${rendered ? 'paper-ready' : ''}`}
            style={{
              width,
              height,
              backgroundColor: page.background || '#ffffff',
              transform: `scale(${cssScale})`,
            }}
          >
            <canvas ref={backgroundElement} className="pdf-background-canvas" aria-label="PDF page background" />
            {textSelectionBounds && (
              <span
                className="selected-text-highlight"
                style={{
                  left: textSelectionBounds.left,
                  top: textSelectionBounds.top,
                  width: textSelectionBounds.width,
                  height: textSelectionBounds.height,
                }}
              />
            )}
            <div className="fabric-canvas-layer">
              <canvas ref={fabricElement} className="fabric-overlay-canvas" />
            </div>
            {guides.vertical.map((position) => (
              <span key={`v-${position}`} className="alignment-guide alignment-guide-vertical" style={{ left: position }} />
            ))}
            {guides.horizontal.map((position) => (
              <span key={`h-${position}`} className="alignment-guide alignment-guide-horizontal" style={{ top: position }} />
            ))}
            {hoveredExtractedText && (
              <span
                className="extracted-hover-outline"
                style={{
                  left: hoveredExtractedText.left,
                  top: hoveredExtractedText.top,
                  width: hoveredExtractedText.width,
                  height: hoveredExtractedText.height,
                }}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  )
})

export default CanvasWorkspace
