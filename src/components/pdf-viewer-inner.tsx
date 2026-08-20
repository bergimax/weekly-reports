"use client";

import { useEffect, useState } from "react";
import { Document, Page, pdfjs } from "react-pdf";
import "react-pdf/dist/Page/AnnotationLayer.css";
import "react-pdf/dist/Page/TextLayer.css";

// Must be set in this module (not a shared setup file): react-pdf falls
// back to its default worker source based on which module runs first.
pdfjs.GlobalWorkerOptions.workerSrc = new URL(
  "pdfjs-dist/build/pdf.worker.min.mjs",
  import.meta.url,
).toString();

export type PdfViewerProps = {
  /** A (signed) URL pointing at the PDF to render. */
  url: string;
  /**
   * Called when the viewer wants a fresh URL (e.g. after the current one
   * expired). Generating/fetching the new URL is the caller's
   * responsibility — out of scope here, see #6/#7.
   */
  onRequestRefresh?: () => void;
};

type Status = "loading" | "ready" | "error";

export function PdfViewerInner({ url, onRequestRefresh }: PdfViewerProps) {
  const [status, setStatus] = useState<Status>("loading");
  const [numPages, setNumPages] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // A new url (e.g. after a refresh) should re-enter the loading state,
  // not keep showing the previous error or stale page count.
  useEffect(() => {
    setStatus("loading");
    setErrorMessage(null);
    setNumPages(0);
  }, [url]);

  return (
    <div data-testid="pdf-viewer">
      {status === "loading" && <p role="status">Caricamento del documento…</p>}

      {status === "error" && (
        <div role="alert">
          <p>Impossibile caricare il documento. Il link potrebbe essere scaduto.</p>
          {errorMessage && <p>{errorMessage}</p>}
          {onRequestRefresh && (
            <button type="button" onClick={onRequestRefresh}>
              Richiedi un nuovo link
            </button>
          )}
        </div>
      )}

      <Document
        key={url}
        file={url}
        loading={null}
        error={null}
        noData={null}
        onLoadSuccess={({ numPages: loadedNumPages }) => {
          setNumPages(loadedNumPages);
          setStatus("ready");
        }}
        onLoadError={(error) => {
          setErrorMessage(error.message);
          setStatus("error");
        }}
      >
        {status === "ready" &&
          Array.from({ length: numPages }, (_, index) => (
            <Page key={index} pageNumber={index + 1} />
          ))}
      </Document>
    </div>
  );
}
