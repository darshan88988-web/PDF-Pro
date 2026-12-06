import { Maximize2 } from 'lucide-react'

export default function BottomZoomBar({ zoom, onZoomChange, pageNumber, pageCount, onFit }) {
  return (
    <div className="bottom-zoom-bar">
      <span className="zoom-page-label">Page {pageNumber} of {pageCount}</span>
      <span className="zoom-divider" />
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
    </div>
  )
}
