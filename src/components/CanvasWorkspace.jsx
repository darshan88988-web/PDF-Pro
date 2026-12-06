import {
  forwardRef, useEffect, useImperativeHandle, useRef, useState,
} from 'react'
import {
  Canvas, Circle, FabricImage, Group, IText, Line, PencilBrush, Polygon, Rect, Triangle,
} from 'fabric'

const DISPLAY_SCALE = 4 / 3

const objectSnapshot = (object) => object?.toObject() ?? null

const CanvasWorkspace = forwardRef(function CanvasWorkspace({
  page, canvasRevision, drawingSettings, pdfDocument, onCanvasChange, onSelectionChange, zoom,
  renderScale, onRenderError,
}, ref) {
  const fabricElement = useRef(null)
  const backgroundElement = useRef(null)
  const viewportElement = useRef(null)
  const canvasRef = useRef(null)
  const objectsRef = useRef(page.objects)
  const drawingSettingsRef = useRef(drawingSettings)
  const changeRef = useRef(onCanvasChange)
  const [guides, setGuides] = useState({ vertical: false, horizontal: false })
  const [rendered, setRendered] = useState(false)
  const width = Math.max(1, Math.round(page.width * renderScale))
  const height = Math.max(1, Math.round(page.height * renderScale))
  const cssScale = DISPLAY_SCALE * zoom / 100 / renderScale

  objectsRef.current = page.objects
  drawingSettingsRef.current = drawingSettings
  changeRef.current = onCanvasChange

  useEffect(() => {
    let cancelled = false
    let canvas
    let isLoading = true
    setRendered(false)
    setGuides({ vertical: false, horizontal: false })

    const syncObjects = () => {
      if (!isLoading && canvas) changeRef.current(canvas.toJSON())
    }
    const reportSelection = () => {
      const active = canvas?.getActiveObject()
      onSelectionChange(objectSnapshot(active))
    }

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
      if (event.target) onSelectionChange(objectSnapshot(event.target))
    })
    canvas.on('object:removed', syncObjects)
    canvas.on('text:changed', syncObjects)
    canvas.on('selection:created', reportSelection)
    canvas.on('selection:updated', reportSelection)
    canvas.on('selection:cleared', () => onSelectionChange(null))
    canvas.on('mouse:dblclick', ({ target }) => {
      if (target?.isType('IText', 'Textbox')) {
        canvas.setActiveObject(target)
        target.enterEditing()
        target.selectAll()
      }
    })
    canvas.on('object:moving', ({ target }) => {
      if (!target) return
      const center = target.getCenterPoint()
      const snapX = Math.abs(center.x - width / 2) < 9
      const snapY = Math.abs(center.y - height / 2) < 9
      if (snapX) target.set('left', Number(target.left) + width / 2 - center.x)
      if (snapY) target.set('top', Number(target.top) + height / 2 - center.y)
      target.setCoords()
      setGuides({ vertical: snapX, horizontal: snapY })
    })
    canvas.on('object:modified', () => setGuides({ vertical: false, horizontal: false }))
    canvas.on('mouse:up', () => setGuides({ vertical: false, horizontal: false }))

    const loadPage = async () => {
      try {
        if (pdfDocument && page.pdfPageNumber) {
          const pdfPage = await pdfDocument.getPage(page.pdfPageNumber)
          const viewport = pdfPage.getViewport({
            scale: renderScale,
            rotation: page.rotation ?? pdfPage.rotate,
          })
          const bg = backgroundElement.current
          bg.width = Math.ceil(viewport.width)
          bg.height = Math.ceil(viewport.height)
          const context = bg.getContext('2d', { alpha: false })
          context.fillStyle = '#ffffff'
          context.fillRect(0, 0, bg.width, bg.height)
          await pdfPage.render({ canvasContext: context, viewport }).promise
        } else if (backgroundElement.current) {
          const bg = backgroundElement.current
          bg.width = width
          bg.height = height
          const context = bg.getContext('2d')
          context.clearRect(0, 0, width, height)
        }
        await canvas.loadFromJSON(objectsRef.current || { objects: [] })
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
        setRendered(true)
      } catch (error) {
        if (!cancelled) onRenderError(error)
      }
    }
    loadPage()

    return () => {
      cancelled = true
      canvasRef.current = null
      canvas.dispose()
    }
  }, [page.id, page.pdfPageNumber, page.rotation, page.width, page.height, canvasRevision, pdfDocument, renderScale, width, height, onRenderError, onSelectionChange])

  useImperativeHandle(ref, () => ({
    saveCurrentPage() {
      const canvas = canvasRef.current
      if (canvas) changeRef.current(canvas.toJSON())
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
      const textbox = new IText(style.text, {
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
        const replacement = new IText('Replace this text', {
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
      active.setCoords()
      canvas.renderAll()
      changeRef.current(canvas.toJSON())
      onSelectionChange(objectSnapshot(active))
    },
    deleteSelected() {
      const canvas = canvasRef.current
      const active = canvas?.getActiveObject()
      if (!canvas || !active) return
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
      changeRef.current(canvas.toJSON())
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

  const pageWidth = width * cssScale
  const pageHeight = height * cssScale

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
            <canvas ref={backgroundElement} className="pdf-background-canvas" />
            <canvas ref={fabricElement} className="fabric-overlay-canvas" />
            {guides.vertical && <span className="alignment-guide alignment-guide-vertical" />}
            {guides.horizontal && <span className="alignment-guide alignment-guide-horizontal" />}
          </div>
        </div>
      </div>
    </div>
  )
})

export default CanvasWorkspace
