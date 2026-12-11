import { useState } from 'react'
import {
  AlignCenter, AlignLeft, AlignRight, ArrowDownToLine, ArrowUpToLine,
  Bold, Italic, Minus, Plus, Trash2, Underline, X,
} from 'lucide-react'

const fontOptions = [
  'Inter', 'Roboto', 'Open Sans', 'Lato', 'Montserrat', 'Poppins', 'Playfair Display', 'Merriweather',
  'Arial', 'Georgia', 'Times New Roman', 'Verdana', 'Courier New',
]

function ColorControl({ label, value, onChange }) {
  return (
    <label className="toolbar-color" title={label}>
      <span>{label}</span>
      <span className="color-swatch" style={{ backgroundColor: value || '#ffffff' }}>
        <input aria-label={label} type="color" value={/^#[0-9a-f]{6}$/i.test(value || '') ? value : '#ffffff'} onChange={(event) => onChange(event.target.value)} />
      </span>
    </label>
  )
}

export default function ContextToolbar({
  selectedObject, page, onUpdateSelection, onDelete, onOrder,
  onBackgroundChange, onOrientationChange, onAlignSelected, renderScale,
}) {
  const [openPopover, setOpenPopover] = useState(null)
  const [popoverPosition, setPopoverPosition] = useState({ top: 0, left: 0 })
  const isText = selectedObject && ['IText', 'Textbox', 'Text'].includes(selectedObject.type)
  const fontSize = Math.round(selectedObject?.fontSize || 24)
  const opacity = Math.round((selectedObject?.opacity ?? 1) * 100)
  const lineHeight = selectedObject?.lineHeight ?? 1.16
  const charSpacing = selectedObject?.charSpacing ?? 0
  const fontFamilyParts = typeof selectedObject?.fontFamily === 'string'
    ? selectedObject.fontFamily.split(',')
    : []
  const hasPdfFontStack = Boolean(selectedObject?.pdfLoadedFontName) || fontFamilyParts.length > 1
  const pdfFallbackFont = selectedObject?.fallbackFontFamily
    || fontFamilyParts[1]?.trim().replace(/^["']|["']$/g, '')
    || 'Inter'

  const togglePopover = (name, event) => {
    if (openPopover === name) {
      setOpenPopover(null)
      return
    }
    const popoverWidth = name === 'spacing' ? 254 : 258
    const bounds = event.currentTarget.getBoundingClientRect()
    setPopoverPosition({
      top: bounds.bottom + 7,
      left: Math.max(8, Math.min(bounds.left, window.innerWidth - popoverWidth - 8)),
    })
    setOpenPopover(name)
  }

  const setFontSizeValue = (value) => {
    const parsed = Number(value)
    if (!Number.isFinite(parsed)) return
    const bounded = Math.min(300, Math.max(6, parsed))
    onUpdateSelection({ fontSize: bounded })
  }
  const setOpacityValue = (value) => {
    onUpdateSelection({ opacity: Number(value) / 100 })
  }

  if (!selectedObject) {
    return (
      <div className="context-toolbar" role="toolbar" aria-label="Page properties">
        <div className="toolbar-group">
          <span className="toolbar-context-label">Page background</span>
          <ColorControl label="Background color" value={page.background} onChange={onBackgroundChange} />
        </div>
        <span className="context-separator" />
        <button className="toolbar-button" type="button" onClick={onOrientationChange} title="Switch page orientation">
          <ArrowUpToLine size={16} className="orientation-icon" /> Switch orientation
        </button>
        <span className="toolbar-hint">Select an object to edit its style</span>
      </div>
    )
  }

  return (
    <div className={`context-toolbar ${isText ? 'text-properties-panel' : ''}`} role="toolbar" aria-label={isText ? 'Text properties' : 'Object properties'}>
      {isText ? (
        <>
          <strong className="properties-panel-heading">Text properties</strong>
          <div className="toolbar-group">
            <select
              className="font-select"
              aria-label="Font family"
              value={hasPdfFontStack
                ? '__pdf_original__'
                : fontOptions.includes(selectedObject.fontFamily) ? selectedObject.fontFamily : 'Arial'}
              onChange={(event) => {
                if (event.target.value !== '__pdf_original__') {
                  onUpdateSelection({
                    fontFamily: event.target.value,
                    pdfLoadedFontName: null,
                    fallbackFontFamily: null,
                  })
                }
              }}
            >
              {hasPdfFontStack && (
                <option value="__pdf_original__">Original PDF Font ({pdfFallbackFont})</option>
              )}
              {fontOptions.map((font) => <option key={font} value={font}>{font}</option>)}
            </select>
            <span className="size-control">
              <button type="button" aria-label="Decrease font size" onClick={() => setFontSizeValue(fontSize - 1)}><Minus size={13} /></button>
              <input aria-label="Font size" type="number" min="6" max="300" value={fontSize} onChange={(event) => setFontSizeValue(event.target.value)} />
              <button type="button" aria-label="Increase font size" onClick={() => setFontSizeValue(fontSize + 1)}><Plus size={13} /></button>
            </span>
          </div>
          <span className="context-separator" />
          <div className="toolbar-group">
            <ColorControl label="Text color" value={selectedObject.fill} onChange={(fill) => onUpdateSelection({ fill })} />
            <button className={`toolbar-icon-toggle ${selectedObject.fontWeight === 'bold' ? 'is-active' : ''}`} type="button" aria-label="Bold" aria-pressed={selectedObject.fontWeight === 'bold'} onClick={() => onUpdateSelection({ fontWeight: selectedObject.fontWeight === 'bold' ? 'normal' : 'bold' })}><Bold size={16} /></button>
            <button className={`toolbar-icon-toggle ${selectedObject.fontStyle === 'italic' ? 'is-active' : ''}`} type="button" aria-label="Italic" aria-pressed={selectedObject.fontStyle === 'italic'} onClick={() => onUpdateSelection({ fontStyle: selectedObject.fontStyle === 'italic' ? 'normal' : 'italic' })}><Italic size={16} /></button>
            <button className={`toolbar-icon-toggle ${selectedObject.underline ? 'is-active' : ''}`} type="button" aria-label="Underline" aria-pressed={Boolean(selectedObject.underline)} onClick={() => onUpdateSelection({ underline: !selectedObject.underline })}><Underline size={16} /></button>
          </div>
          <span className="context-separator" />
          <div className="toolbar-group">
            <button className={`toolbar-icon-toggle ${selectedObject.textAlign === 'left' ? 'is-active' : ''}`} type="button" aria-label="Align left" aria-pressed={selectedObject.textAlign === 'left'} onClick={() => onUpdateSelection({ textAlign: 'left' })}><AlignLeft size={16} /></button>
            <button className={`toolbar-icon-toggle ${selectedObject.textAlign === 'center' ? 'is-active' : ''}`} type="button" aria-label="Align center" aria-pressed={selectedObject.textAlign === 'center'} onClick={() => onUpdateSelection({ textAlign: 'center' })}><AlignCenter size={16} /></button>
            <button className={`toolbar-icon-toggle ${selectedObject.textAlign === 'right' ? 'is-active' : ''}`} type="button" aria-label="Align right" aria-pressed={selectedObject.textAlign === 'right'} onClick={() => onUpdateSelection({ textAlign: 'right' })}><AlignRight size={16} /></button>
          </div>
          <span className="context-separator" />
          <label className="opacity-control">Opacity <input aria-label="Opacity" type="range" min="10" max="100" value={opacity} onChange={(event) => setOpacityValue(event.target.value)} /> <span>{opacity}%</span></label>
          <span className="context-separator" />
          <div className="toolbar-group">
            <button
              className={`toolbar-button toolbar-popover-trigger ${openPopover === 'spacing' ? 'is-active' : ''}`}
              type="button"
              aria-expanded={openPopover === 'spacing'}
              onClick={(event) => togglePopover('spacing', event)}
            >
              Spacing
            </button>
            <button
              className={`toolbar-button toolbar-popover-trigger ${openPopover === 'position' ? 'is-active' : ''}`}
              type="button"
              aria-expanded={openPopover === 'position'}
              onClick={(event) => togglePopover('position', event)}
            >
              Position
            </button>
          </div>
          {openPopover === 'spacing' && (
            <div className="toolbar-popover" style={popoverPosition} role="dialog" aria-label="Text spacing">
              <div className="popover-heading">
                <strong>Text spacing</strong>
                <button type="button" aria-label="Close spacing controls" onClick={() => setOpenPopover(null)}><X size={14} /></button>
              </div>
              <label className="popover-slider-row">
                <span>Line spacing <b>{Number(lineHeight).toFixed(2)}</b></span>
                <input
                  type="range"
                  aria-label="Line spacing"
                  min="0.7"
                  max="2.5"
                  step="0.05"
                  value={lineHeight}
                  onChange={(event) => onUpdateSelection({ lineHeight: Number(event.target.value) })}
                />
              </label>
              <label className="popover-slider-row">
                <span>Letter spacing <b>{charSpacing}</b></span>
                <input
                  type="range"
                  aria-label="Letter spacing"
                  min="-100"
                  max="500"
                  step="10"
                  value={charSpacing}
                  onChange={(event) => onUpdateSelection({ charSpacing: Number(event.target.value) })}
                />
              </label>
            </div>
          )}
          {openPopover === 'position' && (
            <div className="toolbar-popover position-popover" style={popoverPosition} role="dialog" aria-label="Text position">
              <div className="popover-heading">
                <strong>Position</strong>
                <button type="button" aria-label="Close position controls" onClick={() => setOpenPopover(null)}><X size={14} /></button>
              </div>
              <div className="coordinate-inputs">
                <label>X <input
                  aria-label="X position"
                  type="number"
                  step="1"
                  value={Math.round((selectedObject.left || 0) / renderScale)}
                  onChange={(event) => onUpdateSelection({ left: Number(event.target.value) * renderScale })}
                /></label>
                <label>Y <input
                  aria-label="Y position"
                  type="number"
                  step="1"
                  value={Math.round((selectedObject.top || 0) / renderScale)}
                  onChange={(event) => onUpdateSelection({ top: Number(event.target.value) * renderScale })}
                /></label>
              </div>
              <div className="position-align-grid">
                {['left', 'center', 'right', 'top', 'middle', 'bottom'].map((alignment) => (
                  <button
                    key={alignment}
                    type="button"
                    aria-label={`Align ${alignment}`}
                    onClick={() => onAlignSelected(alignment)}
                  >
                    {alignment[0].toUpperCase() + alignment.slice(1)}
                  </button>
                ))}
              </div>
            </div>
          )}
        </>
      ) : (
        <>
          <div className="toolbar-group">
            <ColorControl label="Fill" value={selectedObject.fill} onChange={(fill) => onUpdateSelection({ fill })} />
            <ColorControl label="Border" value={selectedObject.stroke || '#31343b'} onChange={(stroke) => onUpdateSelection({ stroke })} />
            <label className="stroke-width-control">Border width <input aria-label="Border width" type="number" min="0" max="40" value={selectedObject.strokeWidth || 0} onChange={(event) => onUpdateSelection({ strokeWidth: Math.max(0, Number(event.target.value)) })} /></label>
          </div>
          <span className="context-separator" />
          <label className="opacity-control">Opacity <input aria-label="Opacity" type="range" min="10" max="100" value={opacity} onChange={(event) => setOpacityValue(event.target.value)} /> <span>{opacity}%</span></label>
          <span className="context-separator" />
          <div className="toolbar-group">
            <button className="toolbar-button" type="button" onClick={() => onOrder('front')}><ArrowUpToLine size={15} /> Forward</button>
            <button className="toolbar-button" type="button" onClick={() => onOrder('back')}><ArrowDownToLine size={15} /> Backward</button>
          </div>
        </>
      )}
      <span className="toolbar-spacer" />
      <button className="toolbar-icon-toggle delete-tool" type="button" aria-label="Delete selected object" title="Delete selected object" onClick={onDelete}><Trash2 size={16} /></button>
    </div>
  )
}
