# PDFPro

PDFPro is a browser-based PDF editor built with React, Vite, Tailwind CSS, Fabric.js, PDF.js, and pdf-lib.

## Run locally

```sh
npm install
npm run dev
```

Create a production build with `npm run build`; run Oxlint with `npm run lint`.

## Editing workflow

- Upload a PDF from **File → Upload PDF**. Pages are rendered at 2× resolution using PDF.js.
- Existing PDF text is extracted into transparent, selectable Fabric text boxes. Click a line to replace its original pixels with a sampled background mask; its PDF.js-loaded font, web-font fallback, bold/italic styling, and sampled ink color are preserved when editing.
- Use the left rail to add editable text, shapes, images, freehand strokes, and pages. Text boxes can be resized from the sides, moved with the mouse or arrow keys, and aligned with smart guides.
- Select canvas objects to edit their formatting in the contextual toolbar. Text spacing and page-relative position controls are available for text. **Cover & edit** adds a white cover and replacement text.
- Use **Export PDF** to download a PDF containing the original pages and flattened, high-resolution overlays, including text replacement masks. New blank pages are created with pdf-lib.

PDF data and uploaded images are processed in the browser; this app does not upload documents to a server.
