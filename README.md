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
- Use the left rail to add editable text, shapes, images, freehand strokes, and pages.
- Select canvas objects to edit their formatting in the contextual toolbar. **Cover & edit** adds a white cover and replacement text.
- Use **Export PDF** to download a PDF containing the original pages and flattened, high-resolution overlays. New blank pages are created with pdf-lib.

PDF data and uploaded images are processed in the browser; this app does not upload documents to a server.
