import {
  AlignCenter, AlignLeft, AlignRight, ArrowDownToLine, ArrowUpToLine,
  Bold, Italic, Minus, Plus, Trash2, Underline,
} from 'lucide-react'

const fontOptions = ['Arial', 'Georgia', 'Times New Roman', 'Verdana', 'Courier New']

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
  onBackgroundChange, onOrientationChange,
}) {
  const isText = selectedObject && ['IText', 'Textbox', 'Text'].includes(selectedObject.type)
  const fontSize = Math.round(selectedObject?.fontSize || 24)
  const opacity = Math.round((selectedObject?.opacity ?? 1) * 100)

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
      <div className="context-toolbar">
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
    <div className="context-toolbar">
      {isText ? (
        <>
          <div className="toolbar-group">
            <select
              className="font-select"
              aria-label="Font family"
              value={fontOptions.includes(selectedObject.fontFamily) ? selectedObject.fontFamily : 'Arial'}
              onChange={(event) => onUpdateSelection({ fontFamily: event.target.value })}
            >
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
            <button className={`toolbar-icon-toggle ${selectedObject.fontWeight === 'bold' ? 'is-active' : ''}`} type="button" aria-label="Bold" onClick={() => onUpdateSelection({ fontWeight: selectedObject.fontWeight === 'bold' ? 'normal' : 'bold' })}><Bold size={16} /></button>
            <button className={`toolbar-icon-toggle ${selectedObject.fontStyle === 'italic' ? 'is-active' : ''}`} type="button" aria-label="Italic" onClick={() => onUpdateSelection({ fontStyle: selectedObject.fontStyle === 'italic' ? 'normal' : 'italic' })}><Italic size={16} /></button>
            <button className={`toolbar-icon-toggle ${selectedObject.underline ? 'is-active' : ''}`} type="button" aria-label="Underline" onClick={() => onUpdateSelection({ underline: !selectedObject.underline })}><Underline size={16} /></button>
          </div>
          <span className="context-separator" />
          <div className="toolbar-group">
            <button className={`toolbar-icon-toggle ${selectedObject.textAlign === 'left' ? 'is-active' : ''}`} type="button" aria-label="Align left" onClick={() => onUpdateSelection({ textAlign: 'left' })}><AlignLeft size={16} /></button>
            <button className={`toolbar-icon-toggle ${selectedObject.textAlign === 'center' ? 'is-active' : ''}`} type="button" aria-label="Align center" onClick={() => onUpdateSelection({ textAlign: 'center' })}><AlignCenter size={16} /></button>
            <button className={`toolbar-icon-toggle ${selectedObject.textAlign === 'right' ? 'is-active' : ''}`} type="button" aria-label="Align right" onClick={() => onUpdateSelection({ textAlign: 'right' })}><AlignRight size={16} /></button>
          </div>
          <span className="context-separator" />
          <label className="opacity-control">Opacity <input aria-label="Opacity" type="range" min="10" max="100" value={opacity} onChange={(event) => setOpacityValue(event.target.value)} /> <span>{opacity}%</span></label>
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
