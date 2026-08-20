# DOCX → PDF conversion service

Implements backlog issue #7.

## Service

[Gotenberg](https://gotenberg.dev) 8, using its `/forms/libreoffice/convert`
route (LibreOffice under the hood, same engine the architecture doc
proposed). No custom image is built — Gotenberg ships as a ready-to-run
Docker image (`gotenberg/gotenberg:8`), so "the container" for this issue
*is* that public image, configured at deploy time, not application code we
maintain.

## Hosting: Google Cloud Run, not Vercel

Vercel's serverless functions don't support long-running/heavy-binary
containers, which rules it out for a LibreOffice-based converter (per the
gap this issue flagged). Cloud Run is the alternative: it runs arbitrary
containers, scales to zero, and sits in the same GCP project as the Cloud
Storage bucket from #6.

Deploy (no custom build step needed):

```sh
gcloud run deploy pdf-converter \
  --image gotenberg/gotenberg:8 \
  --region europe-west1 \
  --memory 2Gi \
  --cpu 2 \
  --timeout 120s \
  --concurrency 4 \
  --no-allow-unauthenticated \
  --set-env-vars GOTENBERG_API_TIMEOUT=90s
```

- **Memory/CPU**: LibreOffice conversion is memory-hungry; Gotenberg's own
  docs recommend at least 2Gi/2 CPU for reliable conversions of typical
  office documents.
- **Timeout**: 120s ceiling on Cloud Run's side; the app enforces its own
  shorter effective budget indirectly (see "Known limits" below).
- **Concurrency**: kept low (4) — LibreOffice's conversion backend inside
  Gotenberg does not parallelize well per instance; Cloud Run will scale out
  additional instances under load instead.
- **Auth**: `--no-allow-unauthenticated` plus a shared secret header
  (`X-Conversion-Secret`, checked by a thin auth layer in front of
  Gotenberg — Gotenberg itself has no built-in auth) is the pragmatic MVP
  choice: no extra client-side dependency to mint Google-signed ID tokens.
  A more robust production setup would put this behind IAM-authenticated
  invocation instead; noted here as a future hardening step, not done now.

The app reaches the service via two env vars (see `.env.example`):
`PDF_CONVERTER_URL` (the Cloud Run service URL) and
`PDF_CONVERTER_SECRET` (the shared secret, sent as `X-Conversion-Secret`).

## Trigger: automatic, synchronous, right after upload

Chosen over a separate job/queue for MVP simplicity. `POST
/api/submissions/complete` (#6) calls `convertSubmissionIfNeeded` (in
`src/lib/pdf-conversion.ts`) immediately after recording the `Submission`,
*only* when `fileType === "DOCX"`. It downloads the original from GCS,
POSTs it to Gotenberg, and uploads the resulting PDF back to GCS at
`submissions/{cycleId}/converted.pdf` — a fixed, predictable path #8 (PDF
viewer) can look for regardless of whether the original was a PDF or DOCX.

A failed conversion does **not** fail the submission request: the
`Submission` row is already committed by that point, and the original file
is still in the bucket. The response includes a `conversion` field
(`{status: "skipped" | "converted" | "failed", ...}`) so the caller knows
whether a PDF is available yet.

If conversion turns out to be too slow for a synchronous request in
practice (see limits below), moving the trigger to a queue (e.g. Cloud
Tasks enqueued from this same route) is a drop-in change — the conversion
logic itself doesn't assume synchronous invocation.

## Known limits

- **Conversion time**: typically a few seconds for a standard text
  document; can reach 30–60s for large documents with many embedded images
  or complex formatting. Vercel route handlers have their own execution
  time limit (plan-dependent, commonly 60–300s) — a very large DOCX could
  hit that ceiling before Cloud Run's own 120s timeout does. Not yet load
  tested against real documents.
- **Cold starts**: Cloud Run scales to zero; the first conversion after
  idle time pays a cold-start penalty (observed in Gotenberg's own
  benchmarks as several seconds) on top of conversion time itself.
- **Unsupported/degraded cases**:
  - Corrupted or non-DOCX files renamed to `.docx` — Gotenberg/LibreOffice
    will fail the conversion; surfaces as `{status: "failed"}`.
  - Password-protected DOCX files — cannot be opened without the password;
    conversion fails.
  - Macros are not executed (LibreOffice conversion is non-interactive);
    macro-driven content will simply not run, which is intentional/safe
    but means macro-generated content won't appear in the PDF.
  - Complex embedded OLE objects (e.g. embedded spreadsheets, some SmartArt)
    may render imperfectly compared to Word's own rendering — a known
    LibreOffice-conversion limitation, not something this service works
    around.

## Not implemented here

- The Gotenberg deployment itself (this is infrastructure, not app code —
  the `gcloud run deploy` command above is what provisions it; no Terraform
  or other IaC exists yet in this repo).
- The thin auth shim in front of Gotenberg that checks
  `X-Conversion-Secret` before forwarding to the container. Gotenberg has
  no built-in auth, so *something* needs to sit in front of it if it's
  reachable beyond Cloud Run's own IAM gate — either a tiny sidecar/proxy
  container, or Cloud Run's `--no-allow-unauthenticated` alone (dropping
  the shared-secret header entirely) if IAM-based invocation is set up
  instead. Left as a deploy-time decision, tracked here rather than in
  code, since it doesn't change `src/lib/pdf-conversion.ts`.
