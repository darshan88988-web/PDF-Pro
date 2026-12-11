import { Maximize2, Minus, Plus } from 'lucide-react'

export default function BottomZoomBar({
  zoom, onZoomChange, pageNumber, pageCount, pages, activePage, onSelectPage, onFit,
}) {
  const updateZoom = (change) => onZoomChange(Math.max(25, Math.min(200, zoom + change)))

  return (
    <footer className="bottom-zoom-bar" aria-label="Page thumbnails and zoom controls">
      <span className="zoom-page-label">Page {pageNumber} of {pageCount}</span>
      <span className="zoom-divider" />
      <nav className="thumbnail-strip" aria-label="Document pages">
        {pages.map((page, index) => (
          <button
            key={page.id}
            className={`thumbnail-button ${index === activePage ? 'thumbnail-active' : ''}`}
            type="button"
            aria-label={`Go to page ${index + 1}`}
            aria-pressed={index === activePage}
            onClick={() => onSelectPage(index)}
          >
            <span className="thumbnail-page" style={{ aspectRatio: `${page.width} / ${page.height}` }}>
              <span className="thumbnail-content"><i /><i /><i /></span>
            </span>
            <span className="thumbnail-number">{index + 1}</span>
          </button>
        ))}
      </nav>
      <div className="zoom-controls" aria-label="Zoom controls">
        <button className="zoom-step-button" type="button" aria-label="Zoom out" onClick={() => updateZoom(-10)}><Minus size={15} /></button>
      <button className="fit-button" type="button" onClick={onFit} title="Fit to screen"><Maximize2 size={15} /> Fit</button>
      <input
        aria-label="Zoom"
        className="zoom-slider"
        type="range"
        min="25"
        max="200"
        step="5"
        value={zoom}
        onChange={(event) => onZoomChange(Number(event.target.value))}
      />
      <span className="zoom-value">{zoom}%</span>
        <button className="zoom-step-button" type="button" aria-label="Zoom in" onClick={() => updateZoom(10)}><Plus size={15} /></button>
      </div>
    </footer>
  )
}
