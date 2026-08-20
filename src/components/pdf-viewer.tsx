"use client";

import dynamic from "next/dynamic";
import type { PdfViewerProps } from "@/components/pdf-viewer-inner";

export type { PdfViewerProps };

/**
 * react-pdf (pdf.js) touches browser-only globals (DOMMatrix, Worker, ...)
 * at module load time, which crashes Next.js's server-side prerendering
 * even inside a "use client" component — "use client" only means
 * *hydration* happens in the browser, the initial render still runs on the
 * server. Loading the real implementation via next/dynamic with
 * `ssr: false` is what actually skips that server render, so callers of
 * PdfViewer don't need to know or remember this themselves.
 */
export const PdfViewer = dynamic<PdfViewerProps>(
  () => import("@/components/pdf-viewer-inner").then((mod) => mod.PdfViewerInner),
  {
    ssr: false,
    loading: () => <p role="status">Caricamento del documento…</p>,
  },
);
