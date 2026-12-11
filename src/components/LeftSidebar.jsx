import { useRef, useState } from 'react'
import {
  AlignLeft, ChevronLeft, Circle, FileText, ImagePlus, LayoutTemplate,
  Minus, MousePointer2, PenTool, Plus, RectangleHorizontal, Star, Trash2,
  Type, Upload,
} from 'lucide-react'

const tabs = [
  { name: 'Templates', icon: LayoutTemplate },
  { name: 'Elements', icon: RectangleHorizontal },
  { name: 'Text', icon: Type },
  { name: 'Uploads', icon: Upload },
  { name: 'Draw', icon: PenTool },
  { name: 'Pages', icon: FileText },
]

const shapeItems = [
  { label: 'Rectangle', icon: RectangleHorizontal, kind: 'rectangle' },
  { label: 'Circle', icon: Circle, kind: 'circle' },
  { label: 'Line', icon: Minus, kind: 'line' },
  { label: 'Arrow', icon: MousePointer2, kind: 'arrow' },
  { label: 'Star', icon: Star, kind: 'star' },
]

const textPresets = [
  { title: 'Heading', description: 'Make a statement', preset: 'heading', sample: 'Add a heading' },
  { title: 'Subheading', description: 'Add a little context', preset: 'subheading', sample: 'Add a subheading' },
  { title: 'Body text', description: 'Start writing here', preset: 'body', sample: 'Add body text' },
]

export default function LeftSidebar({
  activeTab, onTabChange, drawerOpen, pages, activePage, onSelectPage,
  onAddPage, onDuplicatePage, onDeletePage, onAddText, onAddElement,
  onAddImage, onDrawingChange, onNotify,
}) {
  const imageInput = useRef(null)
  const [isDragging, setIsDragging] = useState(false)
  const [drawingEnabled, setDrawingEnabled] = useState(false)
  const [brushColor, setBrushColor] = useState('#4f46e5')
  const [brushWidth, setBrushWidth] = useState(4)

  const readImage = (file) => {
    if (!file || !['image/png', 'image/jpeg'].includes(file.type)) {
      onNotify('Upload a PNG or JPG image.')
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') onAddImage(reader.result)
    }
    reader.onerror = () => onNotify('This image could not be read.')
    reader.readAsDataURL(file)
  }

  const renderPanel = () => {
    if (activeTab === 'Templates') {
      return (
        <>
          <div className="drawer-heading">
            <div><h2>Design templates</h2><p>Start with a simple layout</p></div>
            <button type="button" className="drawer-close" aria-label="Collapse panel" onClick={() => onTabChange(activeTab)}><ChevronLeft size={17} /></button>
          </div>
          <div className="template-preview-list">
            <button className="template-preview" type="button" onClick={() => { onAddText('heading'); onAddText('body') }}>
              <span className="template-paper template-cover"><i /><i /><i /></span>
              <span><strong>Clean cover</strong><small>Title & body layout</small></span>
            </button>
            <button className="template-preview" type="button" onClick={() => { onAddElement('rectangle'); onAddText('heading') }}>
              <span className="template-paper template-report"><i /><i /><i /><i /></span>
              <span><strong>Simple report</strong><small>Color block & heading</small></span>
            </button>
            <div className="panel-note">Templates add editable elements to your current page.</div>
          </div>
        </>
      )
    }
    if (activeTab === 'Text') {
      return (
        <>
          <div className="drawer-heading"><div><h2>Add text</h2><p>Click a style to add it to your page</p></div><button type="button" className="drawer-close" aria-label="Collapse panel" onClick={() => onTabChange(activeTab)}><ChevronLeft size={17} /></button></div>
          <div className="text-preset-list">
            {textPresets.map((item) => (
              <button key={item.preset} className={`text-preset ${item.preset}`} type="button" onClick={() => onAddText(item.preset)}>
                <span>{item.sample}</span><small>{item.description}</small>
              </button>
            ))}
          </div>
          <div className="drawer-subtitle">QUICK STYLES</div>
          <button type="button" className="quick-style-row" onClick={() => onAddText('editorial')}><span className="style-badge">Aa</span><span><b>Editorial title</b><small>Georgia · bold</small></span><Plus size={15} /></button>
          <button type="button" className="quick-style-row" onClick={() => onAddText('body')}><span className="style-badge style-badge-muted">Aa</span><span><b>Modern body</b><small>Arial · regular</small></span><Plus size={15} /></button>
        </>
      )
    }
    if (activeTab === 'Elements') {
      return (
        <>
          <div className="drawer-heading"><div><h2>Elements</h2><p>Shapes and marks for your page</p></div><button type="button" className="drawer-close" aria-label="Collapse panel" onClick={() => onTabChange(activeTab)}><ChevronLeft size={17} /></button></div>
          <div className="drawer-subtitle">SHAPES</div>
          <div className="shape-grid">
            {shapeItems.map(({ label, icon: Icon, kind }) => (
              <button key={kind} type="button" className="shape-tile" onClick={() => onAddElement(kind)}><Icon size={22} strokeWidth={1.6} /><span>{label}</span></button>
            ))}
          </div>
          <div className="drawer-subtitle">PDF EDITING</div>
          <button className="cover-edit-card" type="button" onClick={() => onAddElement('cover-edit')}>
            <span className="cover-edit-icon"><AlignLeft size={18} /></span>
            <span><b>Cover &amp; edit</b><small>Cover existing content and add replacement text</small></span>
            <Plus size={16} />
          </button>
          <button className="redaction-card" type="button" onClick={() => onAddElement('redaction')}>
            <span className="redaction-sample" />
            <span><b>Whiteout / redaction</b><small>Add an opaque cover box</small></span>
            <Plus size={16} />
          </button>
        </>
      )
    }
    if (activeTab === 'Uploads') {
      return (
        <>
          <div className="drawer-heading"><div><h2>Uploads</h2><p>Add your own images</p></div><button type="button" className="drawer-close" aria-label="Collapse panel" onClick={() => onTabChange(activeTab)}><ChevronLeft size={17} /></button></div>
          <button
            type="button"
            className={`upload-dropzone ${isDragging ? 'drag-active' : ''}`}
            onClick={() => imageInput.current?.click()}
            onDragOver={(event) => { event.preventDefault(); setIsDragging(true) }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(event) => {
              event.preventDefault()
              setIsDragging(false)
              readImage(event.dataTransfer.files[0])
            }}
          >
            <span className="upload-icon"><ImagePlus size={22} /></span>
            <b>Click or drop an image</b>
            <small>PNG or JPG · added to this page</small>
            <span className="upload-choose">Choose files</span>
          </button>
          <input ref={imageInput} className="visually-hidden" type="file" accept="image/png,image/jpeg" onChange={(event) => { readImage(event.target.files?.[0]); event.target.value = '' }} />
          <div className="upload-tip">Uploaded images stay in this document and are included when you export.</div>
        </>
      )
    }
    if (activeTab === 'Draw') {
      return (
        <>
          <div className="drawer-heading"><div><h2>Draw</h2><p>Sketch directly on your page</p></div><button type="button" className="drawer-close" aria-label="Collapse panel" onClick={() => onTabChange(activeTab)}><ChevronLeft size={17} /></button></div>
          <button className={`draw-toggle ${drawingEnabled ? 'is-on' : ''}`} type="button" aria-pressed={drawingEnabled} onClick={() => {
            const enabled = !drawingEnabled
            setDrawingEnabled(enabled)
            onDrawingChange({ enabled, color: brushColor, width: brushWidth })
          }}>
            <span className="draw-toggle-icon"><PenTool size={17} /></span>
            <span><b>{drawingEnabled ? 'Pen is active' : 'Enable pen tool'}</b><small>{drawingEnabled ? 'Draw on the page canvas' : 'Click to start drawing'}</small></span>
            <span className={`toggle-track ${drawingEnabled ? 'toggle-on' : ''}`} />
          </button>
          <label className="drawer-label">Brush color</label>
          <div className="brush-color-row">
            {['#4f46e5', '#1d2433', '#35a37b', '#f4a940'].map((color) => (
              <button key={color} type="button" aria-label={`Brush color ${color}`} className={`brush-swatch ${brushColor === color ? 'selected' : ''}`} style={{ backgroundColor: color }} onClick={() => {
                setBrushColor(color)
                onDrawingChange({ enabled: drawingEnabled, color, width: brushWidth })
              }} />
            ))}
            <label className="custom-brush-color"><input aria-label="Custom brush color" type="color" value={brushColor} onChange={(event) => {
              setBrushColor(event.target.value)
              onDrawingChange({ enabled: drawingEnabled, color: event.target.value, width: brushWidth })
            }} /></label>
          </div>
          <label className="drawer-label brush-width-label">Stroke thickness <span>{brushWidth}px</span></label>
          <input className="drawer-range" type="range" min="1" max="24" value={brushWidth} onChange={(event) => {
            const width = Number(event.target.value)
            setBrushWidth(width)
            onDrawingChange({ enabled: drawingEnabled, color: brushColor, width })
          }} />
          <div className="draw-hint">Turn the pen off to select and edit other objects.</div>
        </>
      )
    }
    return (
      <>
        <div className="drawer-heading"><div><h2>Pages</h2><p>{pages.length} page{pages.length === 1 ? '' : 's'} in your document</p></div><button type="button" className="drawer-close" aria-label="Collapse panel" onClick={() => onTabChange(activeTab)}><ChevronLeft size={17} /></button></div>
        <button type="button" className="add-page-button" onClick={onAddPage}><Plus size={16} /> Add blank page</button>
        <div className="page-list">
          {pages.map((page, index) => (
            <div className={`page-list-item ${index === activePage ? 'page-active' : ''}`} key={page.id}>
              <button className="page-thumb-button" type="button" onClick={() => onSelectPage(index)} aria-label={`Select page ${index + 1}`}>
                <span className="page-thumb" style={{ aspectRatio: `${page.width} / ${page.height}` }}>
                  {index === activePage && <span className="page-thumb-content"><i /><i /><i /></span>}
                </span>
                <span className="page-list-label">Page {index + 1}</span>
              </button>
              <button className="page-actions-button" type="button" aria-label={`Duplicate page ${index + 1}`} title="Duplicate page" onClick={() => onDuplicatePage(index)}><FileText size={14} /></button>
              <button className="page-actions-button page-delete-button" type="button" aria-label={`Delete page ${index + 1}`} title="Delete page" onClick={() => onDeletePage(index)}><Trash2 size={14} /></button>
            </div>
          ))}
        </div>
        <div className="page-footer-actions">
          <button type="button" onClick={onDuplicatePage}><FileText size={15} /> Duplicate current page</button>
          <button type="button" onClick={onDeletePage}><Trash2 size={15} /> Delete current page</button>
        </div>
      </>
    )
  }

  return (
    <aside className="left-sidebar">
      <nav className="navigation-rail" aria-label="Editor tools">
        {tabs.map(({ name, icon: Icon }) => (
          <button
            key={name}
            className={`rail-tab ${activeTab === name ? 'rail-tab-active' : ''}`}
            type="button"
            onClick={() => onTabChange(name)}
            aria-pressed={activeTab === name && drawerOpen}
            aria-expanded={activeTab === name && drawerOpen}
            aria-controls={activeTab === name && drawerOpen ? 'tool-panel' : undefined}
          >
            <Icon size={20} strokeWidth={1.8} />
            <span>{name}</span>
          </button>
        ))}
        <div className="rail-bottom"><span className="rail-avatar">P</span></div>
      </nav>
      {drawerOpen && <div id="tool-panel" className="side-drawer" role="region" aria-label={`${activeTab} tools`}>{renderPanel()}</div>}
    </aside>
  )
}
