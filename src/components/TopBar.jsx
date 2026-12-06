import { useState } from 'react'
import {
  ChevronDown, FilePlus2, FileText, Redo2, Share2, Undo2, Upload, Download,
} from 'lucide-react'

export default function TopBar({
  documentName, onNameChange, pageNumber, pageCount, onUpload, onNewPage,
  onUndo, onRedo, canUndo, canRedo, onExport, isExporting, onShare,
}) {
  const [menuOpen, setMenuOpen] = useState(false)
  return (
    <header className="top-bar">
      <div className="top-left">
        <button className="brand-lockup" type="button" aria-label="PDFPro home">
          <span className="brand-mark"><FileText size={18} strokeWidth={2.2} /></span>
          <span>PDF<span className="brand-accent">Pro</span></span>
        </button>
        <div className="file-menu-wrap">
          <button className="top-menu-button" type="button" onClick={() => setMenuOpen(!menuOpen)}>
            File <ChevronDown size={13} />
          </button>
          {menuOpen && (
            <div className="file-dropdown">
              <button type="button" onClick={() => { onUpload(); setMenuOpen(false) }}>
                <Upload size={15} /> Upload PDF
              </button>
              <button type="button" onClick={() => { onNewPage(); setMenuOpen(false) }}>
                <FilePlus2 size={15} /> New blank page
              </button>
            </div>
          )}
        </div>
        <span className="top-divider" />
        <button className="icon-button dark-icon" title="Undo" aria-label="Undo" disabled={!canUndo} onClick={onUndo}><Undo2 size={17} /></button>
        <button className="icon-button dark-icon" title="Redo" aria-label="Redo" disabled={!canRedo} onClick={onRedo}><Redo2 size={17} /></button>
      </div>
      <div className="doc-title-wrap">
        <input
          aria-label="Document title"
          className="document-title"
          value={documentName}
          onChange={(event) => onNameChange(event.target.value)}
          onBlur={(event) => {
            if (!event.target.value.trim()) onNameChange('Untitled Design.pdf')
          }}
        />
        <span className="saved-dot" title="Saved locally" />
      </div>
      <div className="top-right">
        <span className="header-page-count">{pageNumber} / {pageCount}</span>
        <button className="share-button" type="button" onClick={onShare}><Share2 size={15} /> <span>Share</span></button>
        <button className="export-button" type="button" onClick={onExport} disabled={isExporting}>
          {isExporting ? <span className="spinner" /> : <Download size={15} />}
          {isExporting ? 'Exporting…' : 'Export PDF'}
        </button>
      </div>
    </header>
  )
}
