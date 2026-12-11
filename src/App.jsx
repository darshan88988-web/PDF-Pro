import { useCallback, useRef, useState } from 'react'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import TopBar from './components/TopBar'
import ContextToolbar from './components/ContextToolbar'
import LeftSidebar from './components/LeftSidebar'
import CanvasWorkspace from './components/CanvasWorkspace'
import BottomZoomBar from './components/BottomZoomBar'
import { extractPdfTextBlocks } from './utils/pdfTextExtractor'
import './App.css'

const RENDER_SCALE = 2
const newPage = (width = 612, height = 792) => ({
  id: crypto.randomUUID(),
  width,
  height,
  background: '#ffffff',
  objects: { version: '6.0.0', objects: [] },
})

function App() {
  const [pages, setPages] = useState([newPage()])
  const [activePage, setActivePage] = useState(0)
  const [documentName, setDocumentName] = useState('Untitled Design.pdf')
  const [pdfDocument, setPdfDocument] = useState(null)
  const [pdfBytes, setPdfBytes] = useState(null)
  const [selectedObject, setSelectedObject] = useState(null)
  const [activeTab, setActiveTab] = useState('Templates')
  const [drawerOpen, setDrawerOpen] = useState(() => !window.matchMedia('(max-width: 960px)').matches)
  const [theme, setTheme] = useState('light')
  const [drawingSettings, setDrawingSettings] = useState({ enabled: false, color: '#4f46e5', width: 4 })
  const [zoom, setZoom] = useState(100)
  const [isExporting, setIsExporting] = useState(false)
  const [toast, setToast] = useState('')
  const [undoStack, setUndoStack] = useState([])
  const [redoStack, setRedoStack] = useState([])
  const [canvasRevision, setCanvasRevision] = useState(0)
  const workspaceRef = useRef(null)
  const pagesRef = useRef(pages)
  const activePageRef = useRef(activePage)
  const fileInputRef = useRef(null)
  const toastTimer = useRef(null)

  const setActivePageIndex = useCallback((index) => {
    activePageRef.current = index
    setActivePage(index)
  }, [])

  const notify = useCallback((message) => {
    setToast(message)
    window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(''), 2600)
  }, [])
  const handleRenderError = useCallback((error) => {
    console.error('PDF page render failed:', error)
    notify('This page could not be rendered.')
  }, [notify])

  const commitPages = useCallback((nextPages, track = true) => {
    if (track) {
      setUndoStack((stack) => [...stack.slice(-39), {
        pages: pagesRef.current,
        activePage: activePageRef.current,
      }])
      setRedoStack([])
    }
    pagesRef.current = nextPages
    setPages(nextPages)
  }, [])

  const onCanvasChange = useCallback((objects, { track = true } = {}) => {
    const current = pagesRef.current
    if (JSON.stringify(current[activePage]?.objects) === JSON.stringify(objects)) return
    const next = current.map((page, index) => (
      index === activePage ? { ...page, objects } : page
    ))
    commitPages(next, track)
  }, [activePage, commitPages])

  const onUploadPdf = useCallback(async (file) => {
    if (!file || (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf'))) {
      notify('Choose a valid PDF file to continue.')
      return
    }
    try {
      const pdfjs = await import('pdfjs-dist')
      pdfjs.GlobalWorkerOptions.workerSrc = workerUrl
      const bytes = new Uint8Array(await file.arrayBuffer())
      const loaded = await pdfjs.getDocument({ data: new Uint8Array(bytes) }).promise
      const importedPages = []
      const extractionFailures = []
      for (let pageNumber = 1; pageNumber <= loaded.numPages; pageNumber += 1) {
        const pdfPage = await loaded.getPage(pageNumber)
        const rotation = pdfPage.rotate
        const viewport = pdfPage.getViewport({ scale: 1, rotation })
        let extractedText = []
        try {
          const textContent = await pdfPage.getTextContent()
          extractedText = extractPdfTextBlocks(textContent, viewport, RENDER_SCALE)
        } catch (error) {
          console.error(`Unable to extract text from PDF page ${pageNumber}:`, error)
          extractionFailures.push(pageNumber)
        }
        importedPages.push({
          ...newPage(viewport.width, viewport.height),
          pdfPageNumber: pageNumber,
          rotation,
          extractedText,
        })
      }
      setPdfDocument(loaded)
      setPdfBytes(bytes)
      pagesRef.current = importedPages
      setPages(importedPages)
      setActivePageIndex(0)
      setSelectedObject(null)
      setDocumentName(file.name)
      setUndoStack([])
      setRedoStack([])
      setCanvasRevision((revision) => revision + 1)
      if (extractionFailures.length) {
        notify(`PDF opened, but text extraction failed on ${extractionFailures.length} page${extractionFailures.length === 1 ? '' : 's'}.`)
      }
    } catch (error) {
      console.error('Unable to open PDF:', error)
      notify('This PDF could not be opened. Try another file.')
    }
  }, [notify, setActivePageIndex])

  const addBlankPage = useCallback(() => {
    const page = newPage()
    const next = [...pagesRef.current, page]
    commitPages(next)
    setActivePageIndex(next.length - 1)
    setSelectedObject(null)
  }, [commitPages, setActivePageIndex])

  const changePage = useCallback((index) => {
    if (index < 0 || index >= pagesRef.current.length || index === activePage) return
    workspaceRef.current?.saveCurrentPage()
    setSelectedObject(null)
    setActivePageIndex(index)
  }, [activePage, setActivePageIndex])

  const duplicatePage = useCallback((targetIndex = activePage) => {
    const source = pagesRef.current[targetIndex]
    const duplicate = { ...source, id: crypto.randomUUID(), objects: structuredClone(source.objects) }
    const next = [...pagesRef.current]
    next.splice(targetIndex + 1, 0, duplicate)
    commitPages(next)
    setActivePageIndex(targetIndex + 1)
  }, [activePage, commitPages, setActivePageIndex])

  const deletePage = useCallback((targetIndex = activePage) => {
    if (pagesRef.current.length === 1) {
      notify('A document must contain at least one page.')
      return
    }
    const next = pagesRef.current.filter((_, index) => index !== targetIndex)
    commitPages(next)
    setActivePageIndex(targetIndex === activePage ? Math.max(0, activePage - 1) : activePage > targetIndex ? activePage - 1 : activePage)
    setSelectedObject(null)
  }, [activePage, commitPages, notify, setActivePageIndex])

  const undo = useCallback(() => {
    if (!undoStack.length) return
    const previous = undoStack[undoStack.length - 1]
    setRedoStack((stack) => [...stack, {
      pages: pagesRef.current,
      activePage: activePageRef.current,
    }])
    setUndoStack((stack) => stack.slice(0, -1))
    pagesRef.current = previous.pages
    setPages(previous.pages)
    setActivePageIndex(Math.min(previous.activePage, previous.pages.length - 1))
    setSelectedObject(null)
    setCanvasRevision((revision) => revision + 1)
  }, [setActivePageIndex, undoStack])

  const redo = useCallback(() => {
    if (!redoStack.length) return
    const next = redoStack[redoStack.length - 1]
    setUndoStack((stack) => [...stack, {
      pages: pagesRef.current,
      activePage: activePageRef.current,
    }])
    setRedoStack((stack) => stack.slice(0, -1))
    pagesRef.current = next.pages
    setPages(next.pages)
    setActivePageIndex(Math.min(next.activePage, next.pages.length - 1))
    setSelectedObject(null)
    setCanvasRevision((revision) => revision + 1)
  }, [redoStack, setActivePageIndex])

  const handleExport = useCallback(async () => {
    setIsExporting(true)
    try {
      workspaceRef.current?.saveCurrentPage()
      const finalPages = pagesRef.current
      const { downloadPdf } = await import('./utils/pdfExporter')
      await downloadPdf({
        pages: finalPages,
        originalBytes: pdfBytes,
        filename: documentName.toLowerCase().endsWith('.pdf') ? documentName : `${documentName}.pdf`,
      })
      notify('Your edited PDF has been exported.')
    } catch (error) {
      console.error('PDF export failed:', error)
      notify(`Export failed: ${error.message || 'Unable to create the PDF.'}`)
    } finally {
      setIsExporting(false)
    }
  }, [documentName, notify, pdfBytes])

  const updateActivePage = useCallback((patch) => {
    const next = pagesRef.current.map((page, index) => (
      index === activePage ? { ...page, ...patch } : page
    ))
    commitPages(next)
  }, [activePage, commitPages])

  const addText = (preset = 'body') => workspaceRef.current?.addText(preset)
  const addElement = (kind) => workspaceRef.current?.addElement(kind)
  const updateDrawingSettings = (settings) => {
    setDrawingSettings(settings)
    workspaceRef.current?.setDrawing(settings)
  }

  return (
    <div className="app-shell" data-theme={theme}>
      <TopBar
        documentName={documentName}
        onNameChange={setDocumentName}
        activeTool={activeTab}
        theme={theme}
        onThemeToggle={() => setTheme((current) => current === 'light' ? 'dark' : 'light')}
        onSave={() => {
          workspaceRef.current?.saveCurrentPage()
          notify('Changes saved in this document.')
        }}
        pageNumber={activePage + 1}
        pageCount={pages.length}
        onUpload={() => fileInputRef.current?.click()}
        onNewPage={addBlankPage}
        onUndo={undo}
        onRedo={redo}
        canUndo={undoStack.length > 0}
        canRedo={redoStack.length > 0}
        onExport={handleExport}
        isExporting={isExporting}
        onShare={() => {
          if (navigator.clipboard) navigator.clipboard.writeText(window.location.href)
            .then(() => notify('Editor link copied.'))
            .catch((error) => {
              console.error('Unable to copy the editor link:', error)
              notify('Copying was blocked. Share the URL from your browser address bar.')
            })
          else notify('Share this editor URL from your browser address bar.')
        }}
      />
      <ContextToolbar
        selectedObject={selectedObject}
        page={pages[activePage]}
        onUpdateSelection={(patch) => workspaceRef.current?.updateSelected(patch)}
        onDelete={() => workspaceRef.current?.deleteSelected()}
        onOrder={(direction) => workspaceRef.current?.changeOrder(direction)}
        onBackgroundChange={(background) => updateActivePage({ background })}
        onAlignSelected={(alignment) => workspaceRef.current?.alignSelected(alignment)}
        renderScale={RENDER_SCALE}
        onOrientationChange={() => {
          const currentPage = pages[activePage]
          updateActivePage({
            width: currentPage.height,
            height: currentPage.width,
            ...(currentPage.pdfPageNumber
              ? { rotation: ((currentPage.rotation || 0) + 90) % 360 }
              : {}),
          })
        }}
      />
      <div className="studio-body">
        <LeftSidebar
          activeTab={activeTab}
          onTabChange={(tab) => {
            if (activeTab === tab && drawerOpen) setDrawerOpen(false)
            else {
              setActiveTab(tab)
              setDrawerOpen(true)
            }
          }}
          drawerOpen={drawerOpen}
          pages={pages}
          activePage={activePage}
          onSelectPage={changePage}
          onAddPage={addBlankPage}
          onDuplicatePage={duplicatePage}
          onDeletePage={deletePage}
          onAddText={addText}
          onAddElement={addElement}
          onAddImage={(dataUrl) => workspaceRef.current?.addImage(dataUrl)}
          onDrawingChange={updateDrawingSettings}
          onNotify={notify}
        />
        {drawerOpen && (
          <button
            type="button"
            className="sidebar-scrim"
            aria-label="Close tools panel"
            onClick={() => setDrawerOpen(false)}
          />
        )}
        <main className="workspace-area">
          <CanvasWorkspace
            ref={workspaceRef}
            page={pages[activePage]}
            canvasRevision={canvasRevision}
            theme={theme}
            selectedObject={selectedObject}
            drawingSettings={drawingSettings}
            pdfDocument={pdfDocument}
            onCanvasChange={onCanvasChange}
            onSelectionChange={setSelectedObject}
            zoom={zoom}
            renderScale={RENDER_SCALE}
            onRenderError={handleRenderError}
          />
          <BottomZoomBar
            zoom={zoom}
            onZoomChange={setZoom}
            pageNumber={activePage + 1}
            pageCount={pages.length}
            pages={pages}
            activePage={activePage}
            onSelectPage={changePage}
            onFit={() => setZoom(workspaceRef.current?.fitToScreen() ?? 100)}
          />
        </main>
      </div>
      <input
        ref={fileInputRef}
        className="visually-hidden"
        type="file"
        accept="application/pdf,.pdf"
        onChange={(event) => {
          onUploadPdf(event.target.files?.[0])
          event.target.value = ''
        }}
      />
      {toast && <div className="toast-message" role="status">{toast}</div>}
    </div>
  )
}

export default App
